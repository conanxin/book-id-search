// Hints affect discovery only. No alternate title can qualify a source or
// change the catalog fields passed to the selector.
export function discoveryHint(title: string, writer: string): string {
  if (title === "寻欢作乐" && /^(?:威廉·)?萨[默姆][塞赛]特·毛姆$/u.test(writer))
    return "\n优先检索中文短语「毛姆 寻欢作乐 书评」。作品原名是 Cakes and Ale。若改用英语，只用这个原名和作者名，勿凭中文题名另猜英文书名。";
  if (title === "王尔德童话全集" && writer === "奥斯卡·王尔德")
    return "\n先用简短的中文关键词「王尔德童话全集 书评」检索整部作品集。不要重复作者全名，不要把单篇童话的评论当作全集书评。";
  if (title === "马克·吐温短篇小说选" && writer === "马克·吐温")
    return "\n用中文完整题名「马克·吐温短篇小说选」搭配书评或读后感。保持“短篇小说选”原样，勿扩大到中短篇、单篇或其他精选本。";
  return "";
}

const fold = (s: string) => s.normalize("NFKC").replace(/\s+/gu,"")
  .replace(/[·•‧・.]/gu, "").replace(/馬/gu,"马").replace(/溫/gu,"温")
  .replace(/說/gu,"说").replace(/選/gu,"选");

// A different selection is a lead for checking the contents, never proof
// that the stories or their arrangement match the requested anthology.
export function otherSelection(title: string, author: string, heading: string): boolean {
  if (fold(title) !== "马克吐温短篇小说选" || fold(author) !== "马克吐温") return false;
  const h = fold(heading);
  return !/马克吐温短篇小说选(?:》|$|[（(:])/u.test(h)
    && /马克吐温的?(?:中短篇小说(?:选集?|精选|集)|短篇小说(?:选集|精选|集))/u.test(h);
}
