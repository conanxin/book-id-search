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
    if (!/(?:^|[\s。.!?,;:、”」』"—–-])(?:正如|如|就像|据)?(?:作家|评论家|评论者)? *$/u.test(before)
      || /(?:作者|著者) *(?:是|为|系|[:,])? *(?:作家)? *$/u.test(before)) return false;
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
