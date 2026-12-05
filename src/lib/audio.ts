export interface QariOption {
  code: string;
  name: string;
  folder: string;
  source: 'equran' | 'everyayah';
}

export const DEFAULT_QARI_CODE = 'ea_ayyoub';

export const QARI_LIST: QariOption[] = [
  { code: 'ea_ayyoub', name: 'Muhammad Ayyub', folder: 'Muhammad_Ayyoub_128kbps', source: 'everyayah' },
  { code: '05', name: 'Misyari Rasyid Al-Afasy', folder: 'Misyari-Rasyid-Al-Afasi', source: 'equran' },
  { code: '03', name: 'Abdurrahman As-Sudais', folder: 'Abdurrahman-as-Sudais', source: 'equran' },
  { code: '06', name: 'Yasser Al-Dosari', folder: 'Yasser-Al-Dosari', source: 'equran' },
  { code: '01', name: 'Abdullah Al-Juhany', folder: 'Abdullah-Al-Juhany', source: 'equran' },
  { code: '02', name: 'Abdul Muhsin Al-Qasim', folder: 'Abdul-Muhsin-Al-Qasim', source: 'equran' },
  { code: '04', name: 'Ibrahim Al-Dossari', folder: 'Ibrahim-Al-Dossari', source: 'equran' },
  { code: 'ea_husary', name: 'Mahmoud Khalil Al-Husary', folder: 'Husary_128kbps', source: 'everyayah' },
  { code: 'ea_husary_m', name: 'Mahmoud Khalil Al-Husary (Mujawwad)', folder: 'Husary_Mujawwad_64kbps', source: 'everyayah' },
  { code: 'ea_minshawi', name: 'Muhammad Siddiq Al-Minshawi', folder: 'Minshawy_Murattal_128kbps', source: 'everyayah' },
  { code: 'ea_minshawi_m', name: 'Muhammad Siddiq Al-Minshawi (Mujawwad)', folder: 'Minshawy_Mujawwad_192kbps', source: 'everyayah' },
  { code: 'ea_basit', name: 'Abdul Basit Abdus Samad', folder: 'Abdul_Basit_Murattal_192kbps', source: 'everyayah' },
  { code: 'ea_basit_m', name: 'Abdul Basit Abdus Samad (Mujawwad)', folder: 'Abdul_Basit_Mujawwad_128kbps', source: 'everyayah' },
  { code: 'ea_ghamdi', name: 'Sa’ad Al-Ghamdi', folder: 'Ghamadi_40kbps', source: 'everyayah' },
  { code: 'ea_maher', name: 'Maher Al-Muaiqly', folder: 'MaherAlMuaiqly128kbps', source: 'everyayah' },
  { code: 'ea_shatri', name: 'Abu Bakr Asy-Syathiri', folder: 'Abu_Bakr_Ash-Shaatree_128kbps', source: 'everyayah' },
  { code: 'ea_shuraim', name: 'Saud Asy-Syuraim', folder: 'Saood_ash-Shuraym_128kbps', source: 'everyayah' },
  { code: 'ea_hudhaify', name: 'Ali Al-Hudzaifi', folder: 'Hudhaify_128kbps', source: 'everyayah' },
  { code: 'ea_ajamy', name: 'Ahmad bin Ali Al-Ajamy', folder: 'ahmed_ibn_ali_al_ajamy_128kbps', source: 'everyayah' },
  { code: 'ea_qatami', name: 'Nasser Al-Qatami', folder: 'Nasser_Alqatami_128kbps', source: 'everyayah' },
  { code: 'ea_rifai', name: 'Hani Ar-Rifa’i', folder: 'Hani_Rifai_192kbps', source: 'everyayah' },
  { code: 'ea_jibreel', name: 'Muhammad Jibril', folder: 'Muhammad_Jibreel_128kbps', source: 'everyayah' },
  { code: 'ea_basfar', name: 'Abdullah Basfar', folder: 'Abdullah_Basfar_192kbps', source: 'everyayah' },
  { code: 'ea_budair', name: 'Salah Al-Budair', folder: 'Salah_Al_Budair_128kbps', source: 'everyayah' },
  { code: 'ea_tunaiji', name: 'Khalifah At-Tunaiji', folder: 'khalefa_al_tunaiji_64kbps', source: 'everyayah' },
];

export function getAyahAudioUrl(surah: number, ayah: number, qariCode: string): string {
  const qari = QARI_LIST.find((q) => q.code === qariCode) ?? QARI_LIST[0];
  const s = String(surah).padStart(3, '0');
  const a = String(ayah).padStart(3, '0');
  if (qari.source === 'everyayah') {
    return `https://everyayah.com/data/${qari.folder}/${s}${a}.mp3`;
  }
  return `https://cdn.equran.id/audio-partial/${qari.folder}/${s}${a}.mp3`;
}

let audioCtx: AudioContext | null = null;

export function playBeep(enabled: boolean, freq = 600, duration = 0.12, type: OscillatorType = 'sine') {
  if (!enabled) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.14, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch {
    // Ignore audio context restrictions
  }
}

export function playSuccessFanfare(enabled: boolean) {
  if (!enabled) return;
  [523, 659, 784, 1047].forEach((f, idx) => {
    window.setTimeout(() => playBeep(true, f, 0.2, 'sine'), idx * 130);
  });
}
