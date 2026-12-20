// Small JNI adapter over the public Vosk C API. All calls are serialized on one worker.
#include <jni.h>
#include <stdint.h>

typedef struct VoskModel VoskModel;
typedef struct VoskRecognizer VoskRecognizer;
extern void vosk_set_log_level(int);
extern VoskModel *vosk_model_new(const char *);
extern void vosk_model_free(VoskModel *);
extern VoskRecognizer *vosk_recognizer_new(VoskModel *,float);
extern void vosk_recognizer_free(VoskRecognizer *);
extern int vosk_recognizer_accept_waveform_s(VoskRecognizer *,const short *,int);
extern const char *vosk_recognizer_result(VoskRecognizer *);
extern const char *vosk_recognizer_partial_result(VoskRecognizer *);
extern void vosk_recognizer_reset(VoskRecognizer *);

#define JNI(name) Java_com_omnibotpet_app_OfflineSpeech_##name
JNIEXPORT jlong JNICALL JNI(open)(JNIEnv *e,jclass c,jstring path) {
    const char *dir = (*e)->GetStringUTFChars(e,path,0);
    if (!dir) return 0;
    vosk_set_log_level(-1);
    VoskModel *model = vosk_model_new(dir);
    (*e)->ReleaseStringUTFChars(e,path,dir);
    if (!model) return 0;
    VoskRecognizer *r = vosk_recognizer_new(model,16000.0f);
    vosk_model_free(model);
    return (jlong)(intptr_t)r;
}
JNIEXPORT jint JNICALL JNI(accept)(JNIEnv *e,jclass c,jlong handle,jshortArray input,jint n) {
    if (n < 1 || n > (*e)->GetArrayLength(e,input)) return -1;
    jshort *samples = (*e)->GetShortArrayElements(e,input,0);
    if (!samples) return -1;
    int ret = vosk_recognizer_accept_waveform_s((VoskRecognizer *)(intptr_t)handle,samples,n);
    (*e)->ReleaseShortArrayElements(e,input,samples,JNI_ABORT);
    return ret;
}
JNIEXPORT jstring JNICALL JNI(result)(JNIEnv *e,jclass c,jlong handle,jboolean partial) {
    VoskRecognizer *r = (VoskRecognizer *)(intptr_t)handle;
    const char *s = partial ? vosk_recognizer_partial_result(r) : vosk_recognizer_result(r);
    return (*e)->NewStringUTF(e, s ? s : "{}");
}
JNIEXPORT void JNICALL JNI(reset)(JNIEnv *e,jclass c,jlong handle) {
    vosk_recognizer_reset((VoskRecognizer *)(intptr_t)handle);
}
JNIEXPORT void JNICALL JNI(close)(JNIEnv *e,jclass c,jlong handle) {
    vosk_recognizer_free((VoskRecognizer *)(intptr_t)handle);
}
