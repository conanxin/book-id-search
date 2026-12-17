// A deliberately limited, length-preserving comparison alphabet. No pinyin,
// approximate matching or conversion of public strings, search terms or offsets.
// Leave ambiguous mergers (e.g. 發 and 髮) alone.
const pairs = [
  "慘惨 遠远 與与 戰战 爭争 歷历 險险 國国 見见 論论 經经 濟济 學学 時时 間间 傳传 記记 體体 夢梦 變变 問问 題题 語语 畫画 紅红 樓楼",
  "鄉乡 動动 風风 長长 萬万 書书 讀读 評评 譯译 編编 寫写 講讲 說说 觀观 點点 敘叙 釋释 結结 構构 處处 類类 這这 個个 認认 為为",
  "華华 爾尔 羅罗 瑪玛 麥麦 貝贝 納纳 齊齐 歐欧 喬乔 韋韦 簡简 愛爱 魯鲁 奧奥 張张 劉刘 陳陈 吳吴 葉叶 馬马 藝艺 離离",
  "詩诗 劇剧 讓让 邊边 雜杂 實实 現现 會会 對对 過过 極极 轉转 換换 難难 無无 選选 擇择 種种 溫温 憶忆 殘残 壓压 義义 質质 鮮鲜",
  "購购 買买 賣卖 館馆 範范 賞赏 節节 錄录 導导 閱阅 識识 倫伦 責责 訪访 談谈 續续 圍围 頭头 聲声 總总 專专 試试 網网 課课 樂乐 維维 讚赞 揚扬 繪绘 諷讽 廣广 產产 圖图 門门 達达 資资 筆笔",
].join(" ").split(" ");
const forms = new Map(pairs.map(pair => [pair[0], pair[1]]));

export function comparisonText(value: string): string {
  return value.replace(/讀後/gu, "读后").replace(/\p{Script=Han}/gu, ch => forms.get(ch) ?? ch);
}

// Treat a missing middle dot as typography only inside an entire quoted
// translated title. Never strip punctuation from prose, author names or URLs.
export function alignedWorkTitle(text: string, target: string): string {
  const dotted = /^[\p{Script=Han}]{1,9}(?:[·•・][\p{Script=Han}]{1,9}){1,2}$/u;
  const plain = /^[\p{Script=Han}]{2,18}$/u;
  const key = (s: string) => s.replace(/[·•・]/gu, "");
  if (!dotted.test(target) && !plain.test(target)) return text;
  return text.replace(/《([^《》\n]+)》/gu, (whole, inner: string) => {
    const name = inner.trim().replace(/ *([·•・]) */gu, "$1");
    if (!((dotted.test(name) && plain.test(target)) || (plain.test(name) && dotted.test(target)))) return whole;
    return key(name) === key(target) ? "《" + target + "》" : whole;
  });
}
