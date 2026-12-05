// «Yangiliklar» lentasining tweb'siz mantig'i (sinov: tests/feed.test.mjs).
// Obuna kanallardan qaysilarini o'qishni tanlash, postlarni bitta lentaga yig'ish (albomlarni birlashtirib), vaqt va son yozuvlari.

export type ChannelInfo = {
  peerId: number,
  title: string,
  lastDate: number,          // oxirgi post vaqti (soniya)
  readMax?: number,          // shu mid gacha o'qilgan
  muted?: boolean,
  archived?: boolean
};

export type RawPost = {
  peerId: number,
  mid: number,
  date: number,
  message?: string,
  entities?: any[],
  grouped_id?: string,
  media?: any,
  views?: number,
  service?: boolean
};

export type FeedPost = RawPost & {
  key: string,
  album: RawPost[],          // albomdagi barcha qismlar (bitta post bo'lsa — o'zi)
  unread: boolean
};

export type PickOpts = {includeMuted?: boolean, includeArchived?: boolean, maxAgeDays?: number, now?: number};

/** O'qiladigan kanallar: eng oxirgi post qo'yganlari birinchi. Ovozsiz va arxivdagilar standart bo'yicha ham kiradi (obuna — obuna). */
export function pickChannels(list: ChannelInfo[], opts: PickOpts = {}): ChannelInfo[] {
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  const minDate = opts.maxAgeDays ? now - opts.maxAgeDays * 86400 : 0;
  const seen = new Set<number>();
  return list
    .filter((c) => {
      if(!c.peerId || seen.has(c.peerId)) return false;
      seen.add(c.peerId);
      if(c.muted && opts.includeMuted === false) return false;
      if(c.archived && opts.includeArchived === false) return false;
      return c.lastDate >= minDate;
    })
    .sort((a, b) => b.lastDate - a.lastDate);
}

const mediaWeight = (p: RawPost) => (p.media ? 1 : 0);

/** Bir nechta kanal postlarini bitta lentaga: xizmat xabarlari tashlanadi, albom bitta post bo'ladi, yangilari tepada. */
export function mergePosts(lists: RawPost[][], readMax: Record<number, number> = {}, since = 0): FeedPost[] {
  const groups = new Map<string, RawPost[]>();
  const seen = new Set<string>();
  for(const list of lists) {
    for(const p of list || []) {
      if(!p || p.service || !p.peerId || !p.mid) continue;
      if(since && p.date < since) continue;
      const id = p.peerId + ':' + p.mid;
      if(seen.has(id)) continue;
      seen.add(id);
      const key = p.grouped_id ? p.peerId + ':g' + p.grouped_id : id;
      const g = groups.get(key);
      if(g) g.push(p); else groups.set(key, [p]);
    }
  }
  const out: FeedPost[] = [];
  for(const [key, album] of groups) {
    album.sort((a, b) => a.mid - b.mid);
    // matn albomning qaysi qismida bo'lsa, o'sha asosiy (Telegram ham shunday ko'rsatadi)
    const main = album.find((p) => p.message?.trim()) || album.slice().sort((a, b) => mediaWeight(b) - mediaWeight(a))[0];
    const last = album[album.length - 1];
    const views = Math.max(0, ...album.map((p) => p.views || 0));
    out.push({
      ...main,
      date: Math.max(...album.map((p) => p.date)),
      views: views || undefined,
      key,
      album,
      unread: last.mid > (readMax[main.peerId] ?? Infinity)
    });
  }
  return out.sort((a, b) => b.date - a.date || b.mid - a.mid);
}

const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];

/** Post vaqti: «hozir», «5 daq», «3 soat», «kecha», «12 dek», boshqa yil bo'lsa «12 dek 2025». */
export function postTime(date: number, now = Math.floor(Date.now() / 1000), tzOffsetMin = new Date().getTimezoneOffset()): string {
  const diff = now - date;
  if(diff < 60) return 'hozir';
  if(diff < 3600) return `${Math.floor(diff / 60)} daq`;
  const local = (s: number) => new Date((s - tzOffsetMin * 60) * 1000);
  const d = local(date), n = local(now);
  const dayN = (x: Date) => Math.floor(x.getTime() / 86400000);
  const days = dayN(n) - dayN(d);
  if(days === 0) return `${Math.floor(diff / 3600)} soat`;
  if(days === 1) return 'kecha';
  const s = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return d.getUTCFullYear() === n.getUTCFullYear() ? s : `${s} ${d.getUTCFullYear()}`;
}

/** 950 → «950», 12 400 → «12,4 ming», 3 200 000 → «3,2 mln». */
export function shortCount(n?: number): string {
  if(!n || n < 0) return '0';
  const f = (x: number) => (x >= 100 ? Math.round(x).toString() : (Math.round(x * 10) / 10).toString().replace('.', ','));
  if(n < 1000) return String(n);
  if(n < 1e6) return `${f(n / 1000)} ming`;
  return `${f(n / 1e6)} mln`;
}

/** Matnsiz post uchun yozuv yoki media belgisi. */
export function mediaLabel(media: any): string {
  if(!media) return '';
  switch(media._) {
    case 'messageMediaPhoto': return 'Rasm';
    case 'messageMediaPoll': return 'So\'rovnoma';
    case 'messageMediaGeo': case 'messageMediaGeoLive': case 'messageMediaVenue': return 'Joylashuv';
    case 'messageMediaContact': return 'Kontakt';
    case 'messageMediaWebPage': return 'Havola';
    case 'messageMediaGiveaway': case 'messageMediaGiveawayResults': return 'Sovg\'a o\'yini';
    case 'messageMediaDocument': {
      const attrs: any[] = media.document?.attributes || [];
      const has = (t: string) => attrs.some((a) => a?._ === t);
      if(has('documentAttributeVideo')) return attrs.find((a) => a._ === 'documentAttributeVideo')?.pFlags?.round_message ? 'Dumaloq video' : 'Video';
      if(has('documentAttributeAudio')) return attrs.find((a) => a._ === 'documentAttributeAudio')?.pFlags?.voice ? 'Ovozli xabar' : 'Musiqa';
      if(has('documentAttributeSticker')) return 'Stiker';
      if(has('documentAttributeAnimated')) return 'GIF';
      return 'Fayl';
    }
    default: return 'Post';
  }
}

/** Rasm/video ko'rinishi uchun eni va bo'yi (ko'rsatish qutisining nisbati). Yo'q bo'lsa — null. */
export function mediaSize(media: any): {w: number, h: number, photo: any} | null {
  if(media?._ === 'messageMediaPhoto' && media.photo?.sizes) {
    const s = media.photo.sizes.filter((x: any) => x?.w && x?.h).sort((a: any, b: any) => b.w * b.h - a.w * a.h)[0];
    return s ? {w: s.w, h: s.h, photo: media.photo} : null;
  }
  const doc = media?._ === 'messageMediaDocument' ? media.document : undefined;
  const v = doc?.attributes?.find((a: any) => a?._ === 'documentAttributeVideo' && !a.pFlags?.round_message);
  if(v?.w && v?.h && doc.thumbs?.length) return {w: v.w, h: v.h, photo: doc};
  return null;
}

/** Ko'rsatish qutisi: eni `boxW`, bo'yi nisbatga qarab, lekin [0.5·boxW, 1.25·boxW] oralig'ida (juda uzun rasm lentani egallamasin). */
export function fitBox(w: number, h: number, boxW: number): {w: number, h: number} {
  const ratio = h / w;
  return {w: Math.round(boxW), h: Math.round(Math.min(1.25, Math.max(0.5, ratio)) * boxW)};
}
