// Development only. No network requests on launch, on touch, or when packaging either client.
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { mkdir, open, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const cues = {
  tap:    [0.85, "One bright inquisitive 'chuu-lu?' in two quick, rounded syllables, with a tiny upward pitch scoop."],
  cheek:  [0.85, "One surprised 'kyu-ru!' squeak that pops up, then tumbles down in a soft, bashful trill."],
  double: [1.12, "Two excited, clearly separated 'chuu! chulu!' calls, the second slightly higher, with a bubbly ending."],
  cuddle: [1.35, "A contented 'chuuu-lururu' coo, a long round vowel melting into a gentle descending rolling purr."],
  snack:  [1.06, "Two delicate, crisp, crunchy nibbles and a tiny satisfied high-pitched 'mru!' coo from a miniature squirrel-like creature. No speech, warm and sweet. Intimate clean game sound, sound of small bites of fruit, silence at end."],
  purr:   [1.35, "A tiny, sleepy fluffy creature makes a single adorable, melodic chirrup starting like 'chiu' and purring 'rrrruuuu' softer and lower. Very light breathy and cooey like a dove and a newborn kitten blended together, no meowing. Nonverbal animal close-up. Quiet, no background, no music."],
  book:   [0.69, "One crisp soft page flip of a heavyweight art book, a delicate brushed paper swish ending in a padded feathery contact. One quick movement only, no clicks, clean close-miked studio foley, silent background."],
  plant:  [0.62, "Several tiny dry seeds patter in quick succession into soft soil, very small and close, quiet hollow taps with a hint of granular earth. A single short gesture. Dry natural foley, no music or background."],
  water:  [0.91, "Realistic close-up sound of a short stream of clear water pouring and trickling onto soil, a little liquid gurgle, tail of soft scattered drips. Delicate ASMR garden foley recorded outdoors in absolute stillness, water only."],
  harvest:[0.75, "A soft garden leaf rustle with a round satisfying bouncy cartoon plup as a carrot releases, a tiny double pop with a very short resonant woody body. Pleasant cozy garden UI feedback. Dry sound, no music, no metallic sounds."],
};
const [cue, override, ...extra] = process.argv.slice(2);
if (!Object.hasOwn(cues, cue) || extra.length || (override != null && !override.trim())) {
  console.error('用法  pnpm pet:sfx <' + Object.keys(cues).join('|') + '> [英文音效描述]  每次生成一条并消耗 ElevenLabs 额度。');
  process.exit(cue === '--help' ? 0 : 1);
}
if (!process.env.ELEVENLABS_API_KEY) {
  console.error('请在项目根目录运行 npx -y @elevenlabs/cli@latest onboard init 后重试。');
  process.exit(1);
}
const [durationSeconds, inflection] = cues[cue];
const text = override ?? (['tap', 'cheek', 'double', 'cuddle'].includes(cue) ? [
  'Isolated vocalization of a tiny fluffy fantasy companion with a very high, sweet, living voice.',
  inflection,
  'Expressive anime creature voice acting, soft breath, distinct warm vowel sounds and a flutter of the tongue.',
  'Close dry studio recording. No words, ambience, music, digital beeps, whistles or chimes.',
].join(' ') : inflection);
const dir = join('.voice-cache', 'elevenlabs');
const file = join(dir, cue + '-' + Date.now() + '.mp3');
await mkdir(dir, { recursive: true });
const out = await open(file, 'wx');
try {
  const client = new ElevenLabsClient({ maxRetries: 0 });
  const sound = await client.textToSoundEffects.convert({
    text, modelId: 'eleven_text_to_sound_v3', durationSeconds, promptInfluence: 0.55,
    outputFormat: 'mp3_44100_128', loop: false,
  });
  await pipeline(sound, out.createWriteStream());
  console.log(file);
} catch (err) {
  await out.close();
  await rm(file, { force: true });
  console.error('ElevenLabs 生成失败', err.statusCode || err.cause?.code || err.name, err.body?.detail?.status || '');
  process.exitCode = 1;
}
