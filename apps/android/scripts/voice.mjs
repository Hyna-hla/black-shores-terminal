import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const artifacts = {
  'vosk.aar': [
    'https://repo.maven.apache.org/maven2/com/alphacephei/vosk-android/0.3.75/vosk-android-0.3.75.aar',
    'ab2f8b91ac8051561aa325546b35fed9a68b36b8121bac5c6fb927525c4adfad',
  ],
  'cn.zip': [
    'https://alphacephei.com/vosk/models/vosk-model-small-cn-0.22.zip',
    '3af8b0e7e0f835ae9d414ce5df580237a3cfb08d586c9fbbb0f7ff29ad5b14ba',
  ],
};

const abiTargets = { 'arm64-v8a': 'aarch64', 'armeabi-v7a': 'armv7a', x86_64: 'x86_64' };
function resolveSiblingCache(root) {
  return process.env.OMNI_VOICE_CACHE || path.resolve(root, '../../../bot-avatar-wuwa/apps/mobile-pet/.voice-cache');
}

export function stageVoice(root, unpacked, sdk) {
  const cache = path.join(root, '.voice-cache');
  fs.mkdirSync(cache, { recursive: true });

  const ndk = [
    process.env.ANDROID_NDK_HOME,
    process.env.ANDROID_NDK_ROOT,
    'D:/Visual Studio shared/Android/AndroidNDK/android-ndk-r23c',
    ...(fs.existsSync(path.join(sdk, 'ndk'))
      ? fs.readdirSync(path.join(sdk, 'ndk')).sort().reverse().map((v) => path.join(sdk, 'ndk', v))
      : []),
  ].find((p) => p && fs.existsSync(path.join(p, 'toolchains/llvm/prebuilt/windows-x86_64/bin/clang.exe')));

  if (!ndk) throw Error('Set ANDROID_NDK_HOME for Android speech recognition.');
  const clang = path.join(ndk, 'toolchains/llvm/prebuilt/windows-x86_64/bin/clang.exe');

  for (const [name, [url, sha]] of Object.entries(artifacts)) {
    const target = path.join(cache, name);
    if (!fs.existsSync(target)) {
      const sibling = path.join(resolveSiblingCache(root), name);
      if (fs.existsSync(sibling)) {
        fs.copyFileSync(sibling, target);
      } else {
        execFileSync('curl.exe', ['-fsSL', '--retry', '3', url, '-o', target + '.part'], { stdio: 'inherit' });
        if (createHash('sha256').update(fs.readFileSync(target + '.part')).digest('hex') !== sha) {
          throw Error('Checksum mismatch: ' + name);
        }
        fs.renameSync(target + '.part', target);
      }
    }
    if (createHash('sha256').update(fs.readFileSync(target)).digest('hex') !== sha) {
      throw Error('Checksum mismatch: ' + name);
    }
  }

  const voice = path.join(unpacked, 'assets/voice');
  fs.mkdirSync(voice, { recursive: true });
  execFileSync('tar.exe', ['-xf', path.join(cache, 'cn.zip'), '-C', voice, '--strip-components', '1']);
  if (!fs.existsSync(path.join(voice, 'am/final.mdl'))) throw Error('Incomplete Chinese speech model.');

  fs.copyFileSync(path.join(root, 'assets/Apache-2.0.txt'), path.join(voice, 'LICENSE.txt'));
  fs.writeFileSync(
    path.join(voice, 'NOTICE.txt'),
    'Vosk Android 0.3.75 and vosk-model-small-cn 0.22 — Alpha Cephei Inc. Apache 2.0. https://alphacephei.com/vosk/',
  );

  const jniDir = path.join(cache, 'jni');
  if (!fs.existsSync(jniDir)) {
    execFileSync('tar.exe', ['-xf', path.join(cache, 'vosk.aar'), '-C', cache, 'jni']);
  }

  for (const [abi, arch] of Object.entries(abiTargets)) {
    const out = path.join(unpacked, 'lib', abi);
    fs.mkdirSync(out, { recursive: true });
    fs.copyFileSync(path.join(jniDir, abi, 'libvosk.so'), path.join(out, 'libvosk.so'));
    execFileSync(
      clang,
      [
        `--target=${arch}-linux-android${arch === 'armv7a' ? 'eabi' : ''}26`,
        '-Oz', '-shared', '-fPIC', '-fvisibility=hidden',
        '-Wl,-z,max-page-size=16384', '-Wl,--no-undefined',
        path.join(root, 'native/voice.c'),
        '-L' + out, '-lvosk',
        '-o', path.join(out, 'libomnivoice.so'),
      ],
      { stdio: 'inherit' },
    );
  }
}
