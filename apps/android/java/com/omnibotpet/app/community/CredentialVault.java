package com.omnibotpet.app.community;

import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.regex.Pattern;

/**
 * Per-(adapterId, accountId) AES-256-GCM encrypted credential vault.
 * Pure Java core so desktop JDK tests exercise real AES-GCM without android.jar.
 */
public final class CredentialVault {
    public static final String ANDROID_KEYSTORE = "AndroidKeyStore";
    public static final String KEY_ALIAS = "omni_community_vault_v1";
    public static final String TRANSFORMATION = "AES/GCM/NoPadding";
    public static final int GCM_IV_LENGTH = 12;
    public static final int GCM_TAG_BITS = 128;
    private static final int GCM_TAG_BYTES = GCM_TAG_BITS / 8;
    private static final int MAX_ID_LENGTH = 128;
    private static final Pattern SAFE_ID_PATTERN = Pattern.compile("^[a-zA-Z0-9._-]+$");
    private static final SecureRandom RANDOM = new SecureRandom();

    public interface CipherBackend {
        byte[] encrypt(byte[] plaintext, byte[] aad) throws Exception;
        byte[] decrypt(byte[] ivAndCiphertext, byte[] aad) throws Exception;
    }

    /** Real AES-GCM backend: [12-byte random IV][ciphertext + 128-bit GCM tag]. */
    public static final class AesGcmCipherBackend implements CipherBackend {
        private final SecretKey secretKey;

        public AesGcmCipherBackend(SecretKey secretKey) {
            if (secretKey == null) {
                throw new IllegalArgumentException("secretKey is required");
            }
            this.secretKey = secretKey;
        }

        @Override
        public byte[] encrypt(byte[] plaintext, byte[] aad) throws Exception {
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            // Let provider generate fresh random IV (required by AndroidKeyStore).
            cipher.init(Cipher.ENCRYPT_MODE, secretKey);
            byte[] iv = cipher.getIV();
            if (iv == null || iv.length != GCM_IV_LENGTH) {
                throw new IllegalStateException("Expected 12-byte GCM IV from cipher provider");
            }
            if (aad != null && aad.length > 0) {
                cipher.updateAAD(aad);
            }
            byte[] cipherBytes = cipher.doFinal(plaintext);
            byte[] out = new byte[iv.length + cipherBytes.length];
            System.arraycopy(iv, 0, out, 0, iv.length);
            System.arraycopy(cipherBytes, 0, out, iv.length, cipherBytes.length);
            return out;
        }

        @Override
        public byte[] decrypt(byte[] ivAndCiphertext, byte[] aad) throws Exception {
            if (ivAndCiphertext == null || ivAndCiphertext.length < GCM_IV_LENGTH + GCM_TAG_BYTES) {
                throw new IllegalArgumentException("Vault ciphertext is truncated or malformed");
            }
            byte[] iv = Arrays.copyOfRange(ivAndCiphertext, 0, GCM_IV_LENGTH);
            byte[] cipherBytes = Arrays.copyOfRange(ivAndCiphertext, GCM_IV_LENGTH, ivAndCiphertext.length);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, secretKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
            if (aad != null && aad.length > 0) {
                cipher.updateAAD(aad);
            }
            return cipher.doFinal(cipherBytes);
        }
    }

    private final File vaultDir;
    private final CipherBackend backend;

    public CredentialVault(File vaultDir, SecretKey secretKey) {
        this(vaultDir, new AesGcmCipherBackend(secretKey));
    }

    public CredentialVault(File vaultDir, CipherBackend backend) {
        if (vaultDir == null) {
            throw new IllegalArgumentException("vaultDir is required");
        }
        if (backend == null) {
            throw new IllegalArgumentException("CipherBackend is required");
        }
        this.vaultDir = vaultDir;
        this.backend = backend;
    }

    public static String validateId(String id, String label) {
        if (id == null || id.isEmpty() || id.length() > MAX_ID_LENGTH) {
            throw new IllegalArgumentException("Invalid " + label + ": must be 1.." + MAX_ID_LENGTH + " chars");
        }
        if (".".equals(id)
            || "..".equals(id)
            || id.contains("..")
            || id.indexOf('/') >= 0
            || id.indexOf('\\') >= 0
            || id.indexOf('\0') >= 0
            || !SAFE_ID_PATTERN.matcher(id).matches()) {
            throw new IllegalArgumentException("Unsafe " + label + " rejected");
        }
        return id;
    }

    private static byte[] aadFor(String adapterId, String accountId) {
        return (adapterId + "\0" + accountId).getBytes(StandardCharsets.UTF_8);
    }

    private File resolveEntryFile(String adapterId, String accountId) throws IOException {
        String safeAdapter = validateId(adapterId, "adapterId");
        String safeAccount = validateId(accountId, "accountId");
        if (!vaultDir.exists() && !vaultDir.mkdirs() && !vaultDir.isDirectory()) {
            throw new IOException("Unable to create credential vault directory");
        }
        File canonicalDir = vaultDir.getCanonicalFile();
        File target = new File(canonicalDir, safeAdapter + "__" + safeAccount + ".enc").getCanonicalFile();
        String dirPrefix = canonicalDir.getPath();
        if (!dirPrefix.endsWith(File.separator)) {
            dirPrefix = dirPrefix + File.separator;
        }
        if (!target.getPath().startsWith(dirPrefix) || !canonicalDir.equals(target.getParentFile())) {
            throw new IllegalArgumentException("Vault path escaped vault directory");
        }
        return target;
    }

    public boolean has(String adapterId, String accountId) {
        try {
            File target = resolveEntryFile(adapterId, accountId);
            return target.isFile();
        } catch (IOException e) {
            return false;
        }
    }

    public String get(String adapterId, String accountId) throws Exception {
        File target = resolveEntryFile(adapterId, accountId);
        if (!target.isFile()) {
            return null;
        }
        byte[] encrypted = Files.readAllBytes(target.toPath());
        byte[] plaintext = backend.decrypt(encrypted, aadFor(adapterId, accountId));
        return new String(plaintext, StandardCharsets.UTF_8);
    }

    public void set(String adapterId, String accountId, String secretJson) throws Exception {
        if (secretJson == null || secretJson.trim().isEmpty()) {
            throw new IllegalArgumentException("secretJson must be non-empty");
        }
        File target = resolveEntryFile(adapterId, accountId);
        byte[] encrypted = backend.encrypt(
            secretJson.getBytes(StandardCharsets.UTF_8),
            aadFor(adapterId, accountId)
        );
        byte[] nonce = new byte[6];
        RANDOM.nextBytes(nonce);
        StringBuilder suffix = new StringBuilder();
        for (byte b : nonce) {
            suffix.append(String.format("%02x", b & 0xff));
        }
        File tmp = new File(target.getParentFile(), target.getName() + "." + suffix + ".tmp");
        try {
            try (FileOutputStream fos = new FileOutputStream(tmp)) {
                fos.write(encrypted);
                fos.flush();
                fos.getFD().sync();
            }
            Path src = tmp.toPath();
            Path dst = target.toPath();
            try {
                Files.move(src, dst, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(src, dst, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (Exception e) {
            if (tmp.exists()) {
                tmp.delete();
            }
            throw e;
        }
    }

    public boolean delete(String adapterId, String accountId) {
        try {
            File target = resolveEntryFile(adapterId, accountId);
            return target.isFile() && target.delete();
        } catch (IOException e) {
            return false;
        }
    }
}
