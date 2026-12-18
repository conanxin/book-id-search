// Work-level criticism only. Receives comparisonText copies, after the
// single-source cut, attribution, title ambiguity and non-review vetoes.
type Credit = { text: string; country?: string; fromMetadata: boolean };
const fold = (s: string) => s.normalize("NFKC").trim().replace(/\s+/gu," ")
  .replace(/術/gu,"术").replace(/親/gu,"亲").replace(/調/gu,"调")
  .replace(/話/gu,"话").replace(/員/gu,"员").replace(/飛/gu,"飞").replace(/俠/gu,"侠")
  .replace(/懸/gu,"悬").replace(/後/gu,"后").replace(/續/gu,"续").replace(/導/gu,"导");
const otherMedium = /舞台剧|改编|改写|演出报道|导演|剧照|主演|演员|本场演出|本次演出|这场演出|话剧版|观剧|观后感|电影|影评|影片|剧评|电视剧|动画片|购票|票价|巡演|剧院|首演|\b(?:movie|film|theatre|theater|screenplay|adaptation)\b/iu;
const listing = /介绍页|书籍介绍|内容简介|作者简介|商品|购书|购买|评分|出版(?:社|时间|信息)|定价|[★☆]|样章|电子书|下载|百科|目录|访谈|采访|范文|精选|合集|汇编|转载自|摘录|转载稿|读后感\s*[(第\d]|篇[一二三四五六七八九十\d]+|[一二三四五六七八九十\d]+篇读后感|\b(?:isbn|ratings?|reviews|paperback|hardcover)\b/iu;
const disputed = /作者(?:[:是]|为(?!何))|(?:不是|并非|非由|并不是)(?:作家|作者)?[^。!?;]{0,14}(?:写的|所著|创作|撰写)|作者(?!王尔德)\p{Script=Han}{1,6}王尔德|作者另有|并非作者|并非由|不是由|误署|误传|冒名|原作者|原著作者|书评人|译者|评论者|书评作者|编译|主编|翻译|署名有误|同名作品|同名新作|误认|续作|盗用|误标|续篇|附集|番外|外传/u;

// Only the linked bilingual work can use a short translated writer name.
// Mere mentions of spectators and the stage also occur in literary criticism.
function play(h:string, b:string) {
  if (/[·•・]王尔德|王尔德(?:译|评|编)|(?:并非|不是|误以为|译者|评论家)王尔德(?=的|创作|所著|写的|本人|[。!?; ])|《理想丈夫[^》]|理想丈夫(?:续|外传|附集)/u.test(h+" "+b)) return false;
  const direct = /(?:^|[—: ])王尔德的(?:社会|讽刺|风俗|政治|家庭){0,2}(?:戏剧|剧本|喜剧|剧作)《理想丈夫》$/u.test(h);
  const bilingual = /^an ideal husband\s*[|:—-]?\s*理想丈夫(?:$|[-:—][^《》]+$)/iu.test(h)
    && /(?:本剧|本书|剧本)的作者王尔德[ ,。]/u.test(b) && b.includes("王尔德的《理想丈夫》");
  return (direct || bilingual) && !/[《》]/u.test(h.replace("《理想丈夫》",""))
    && /(?:^|[ ,。;!?]|而|但)王尔德(?:在(?:本剧|剧中|这部戏)中?)?(?:塑造|刻画|描写|揭示|讽刺)/u.test(b)
    && /悬念|对白|对话|情节|人物关系/u.test(b) && /结局|讽刺|反讽|矛盾|潜台词/u.test(b);
}

// Only admit a reading explicitly pairing the expanded title or alias with
// the catalog writer. The character name or the translated title alone fails.
function pan(h:string, b:string) {
  const text = h+" "+b;
  if (/小飞侠|彼得·?潘/u.test(h) && !/小飞侠彼得·?潘/u.test(h)) return false;
  if (/[《》]/u.test(h) || /《(?!(?:小飞侠)?彼得·?潘》)|(?:别名|续集|外传|续篇|续写)|(?:不是|并非|误传|译者|[·•・])詹姆斯/u.test(text)) return false;
  const lead = b.slice(0,180);
  const by = /(?:^|[。: —])(?:读|重读)詹姆斯·巴里《彼得·?潘》/u.test(lead)
    && /小飞侠彼得·?潘/u.test(b) && /詹姆斯·巴里(?:笔下|写道|描写)/u.test(b);
  const expanded = /(?:^|[。: —])读《小飞侠彼得·?潘》有感/u.test(lead)
    && /《小飞侠彼得·?潘》是(?:一位[^《》。;!?]{0,14}(?:先生|作家))?詹姆斯·巴里(?:写的|所著|创作的)/u.test(lead);
  return (by || expanded) && /人物|塑造|描绘|角色/u.test(b)
    && /隐喻|象征|我常常会想|我认为|让我|我希望|我觉得/u.test(b);
}

// A chapter may cover an essay collection even without a book-review heading.
// Require an exact set-level title, explicit authorship and multiple examples
// in the discussion of that collection, not just names in the bibliography.
function essays(target:string, name:string, h:string, b:string) {
  if (!/^\p{Script=Han}{2,10}杂文$/u.test(target) || !/^\p{Script=Han}{2,4}$/u.test(name)
      || !h.includes(name) || !h.includes("杂文") || /[《》]|附集|附录|选集|二集|末编|续编|补编/u.test(h)
      || !/欣赏|赏析|评|艺术|风格|论|笔法|特色/u.test(h)) return false;
  const book="《"+target+"》";
  if (!b.includes(book) || new RegExp("《"+target+"(?:附集|附录|续|二集|末编|选|补)","u").test(b)) return false;
  const count="[两二三四五六七八九十2-9]";
  const first = new RegExp(book+"共"+count+"集[^《》]{0,64}由"+name+"(?:亲自)?编定","u");
  const set = new RegExp(count+"本"+book+"即"+name+"(?:晚年|早期|后期)?杂文","u");
  const author = new RegExp("(?:^|[ ,。;!?])"+name+"的杂文(?:就有|共|有|分为)"+count+"集"+book,"u");
  const start = first.test(b) || set.test(b) ? 0 : b.search(author);
  if (start<0) return false;
  const section = b.slice(start);
  const works = new Set([...section.matchAll(/《([^《》]{2,28})》|〈([^〈〉]{2,28})〉/gu)]
    .map(m=>m[1]??m[2]).filter(x=>!x.includes(target)));
  return works.size>=2 && /笔法|笔调|叙述|语言|技巧|风格|论证/u.test(section)
    && /艺术|精髓|深刻|批判|感染力|反讽|讽刺/u.test(section);
}

export function scopedReview(title:string, credits:Credit[], heading:string, excerpt:string) {
  if (credits.length!==1 || credits[0].fromMetadata) return;
  const {country,text:name}=credits[0], target=fold(title);
  const h=fold(heading), raw=fold(excerpt);
  const text=h+" "+raw;
  if (otherMedium.test(text) || listing.test(text) || disputed.test(text)) return;
  const b=raw.split(/参考书目|参考文献|文献目录/u,1)[0].replace(/[“「『"][^”」』"]{16,}[”」』"]/gu,"…");
  if (b.length<280) return;
  if (/^(?:英|英国)$/u.test(country??"")) {
    if (target==="理想丈夫" && name==="奥斯卡·王尔德" && play(h,b)) return "full" as const;
    if (target==="小飞侠" && name==="詹姆斯·巴里" && pan(h,b)) return "alias" as const;
  }
  if (!country && essays(target,name,h,b)) return "full" as const;
}
