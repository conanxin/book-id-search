// The caller supplies one validated Han name and two normalized fields
// separated by a newline. Only the target work has been masked as 《》.
export function quotedCommentator(text: string, name: string): boolean {
  const parts = text.split(name);
  if (parts.length === 1) return false;
  let needsOtherWriter = false;
  // Each occurrence must be a speaker. A separate credit in either field
  // survives, including an author explicitly introduced as the speaker.
  for (let i = 1; i < parts.length; i++) {
    const before = parts[i - 1], after = parts[i];
    // A comparison credits neither the model nor the figure of speech.
    // Consume only that occurrence. A separate writer credit still counts.
    if (/(?:比作|比成|比为|比喻为) *[“「『"‘']? *(?:(?:现在|当代|今天|当今|现代|中国)的|另一个)? *[“「『"‘']? *$/u.test(before)
      && /^(?:先生|女士)?(?:$|[\s,。:;!?、”」』"’'])/u.test(after)) continue;
    // A quotation can follow the verb, or the cited person can be the
    // agent in a passive construction. Never join fields across the newline.
    // An independent writing credit in the other field still defeats this veto.
    if (/(?:书评作者|书评人|评论者|评者|撰文|译者|翻译|主编) *:? *$/u.test(before)
      || /^ *(?:撰文|评介|书评人|主编|编译|翻译|译)(?:$|[\s,。:;!?])/u.test(after)) continue;
    if (/(?:作者|著者) *(?:是|为|系|[:,])? *(?:作家)? *$/u.test(before)) return false;
    if (/(?:被|由) *(?:作家|评论家)? *$/u.test(before)
      && /^ *(?:先生|女士)? *(?:曾经|曾|也|又)? *(?:称作|称为|稱作|稱为|誉为|譽为|形容为|概括为|表述为|比作|叫作|叫做|命名为) *[:]? *["“「『‘']/u.test(after)) continue;
    if (/(?:引用|援引|借用|套用)(?:了)? *$/u.test(before)
      && /^ *(?:先生|女士)? *(?:的(?:一段|一句|这句|那句)?(?:话|話|名言|原话|原話|说法|观点|名句|评语)|所说的?) *[,;:]? *["“「『‘']/u.test(after)) continue;
    if (/^ *(?:先生|女士)? *(?:评|点评|评述|评论|评析|读|重读) *《》/u.test(after)) continue;
    if (!/(?:^|[\s。.!?,;:、”」』"—–-])(?:正如|如|就像|据)?(?:作家|评论家|评论者)? *$/u.test(before)) return false;
    // Punctuation can introduce reported speech without opening quotes.
    // Use spaces only so a verb in the excerpt cannot complete a headline.
    if (/^ *(?:先生|女士)? *(?:曾经|曾|也|又|还)?(?:这样|如此|所)?(?:说|讲)(?:道|过|的)? *[:,“「『"‘']/u.test(after)) continue;
    // A judgment can also express the author's own argument. Retain the
    // stronger requirement of a quotation and a competing work credit.
    if (!/^ *(?:先生|女士)? *(?:曾经|曾)?(?:感叹|感嘆|评价|评论|认为)(?:道)? *[:,]? *["“「『]/u.test(after)) return false;
    needsOtherWriter = true;
  }
  if (!needsOtherWriter) return true;
  const origin = /《》(?:是|由)([\p{Script=Han}]{2,4}?)(?:(?:先生|女士)在|(?:创作|所著|撰写)|的(?:长篇小说|小说|作品|散文集|著作))/gu;
  for (const [, writer] of text.matchAll(origin)) {
    if (!writer.endsWith(name) && !/作者|作家|自己|本人|他人|别人|读者|我们|他们|大家|一部|一篇|优秀|经典|独特/u.test(writer)) return true;
  }
  return false;
}
