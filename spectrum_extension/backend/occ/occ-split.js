// OccSplit: cuts the parts of an announcement that address other OCCs when it speaks to several in
// blocks. What comes before the first OCC marker is common. After that, a part starts at a marker and
// runs to the next marker (the last one to the end of the post); only the part whose marker names my
// OCC is kept. Blank paragraphs, headings and list ends don't end a part. Inside another OCC's part
// every block and every bit of loose text is cut (blank paragraphs too), except what names my OCC
// itself; tags with no text between them stay so the HTML stays balanced, but an image or embed goes.
// Port of the Android app's OccSplit (in OccRanges.kt). OccMatcher is read at call time only.
const OccSplit = (() => {
  const nbsp = /&#160;|&#x0*a0;| /gi;
  const tag = /<(\/?)(li|p|h[1-6]|ul|ol)\b[^>]*>/gi;
  const liTag = /<(\/?)li\b[^>]*>/gi;
  const blockOpen = /<(?:p|li|h[1-6]|ul|ol)\b/i;
  const nested = /<(?:p|li|h[1-6]|ul|ol|div)\b/i;
  const br = /<br\b[^>]*>/i;
  const brAll = /<br\b[^>]*>/gi;
  const tagStart = /<\/?[a-zA-Z]/;
  const media = /<(?:img|iframe|video|audio|object|embed)\b/i;
  const bareRest = /^\s*($|[^\p{L}\s])/u;
  const occKeyword = /^[^\p{L}]{0,3}occ/iu;
  const namesMore = /\b(?:occ\w*|groups?|kumpulan|kump)\s*[:#.]?\s*\d/i;

  // A paragraph, heading, list item, br-separated line or plain-text line.
  function block(raw) {
    return { kind: 'block', raw, text: OccMatcher.stripHtml(raw.replace(nbsp, ' ')) };
  }

  // Whatever sits between blocks: list tags, the tags around br-separated lines, loose text.
  function plain(raw) {
    return { kind: 'plain', raw };
  }

  // Regex.find(text, from): the first match at or after from, or null. re must have the g flag.
  function findFrom(re, str, from) {
    re.lastIndex = from;
    return re.exec(str);
  }

  function hasAll(set, wanted) {
    for (const v of wanted) if (!set.has(v)) return false;
    return true;
  }

  function union(a, b) {
    const out = new Set(a);
    for (const v of b) out.add(v);
    return out;
  }

  function names(myOcc, str) {
    return OccMatcher.mentions(str).has(myOcc) || OccMatcher.leading(str).has(myOcc);
  }

  // The marker a block opens with, or null when it doesn't count as one.
  function markerOf(str, named) {
    const lead = OccMatcher.leadingMarker(str);
    if (lead === null) return null;
    // Without the OCC keyword it must be a bare "Group N:" for OCCs the post names, not "Group 3 must resubmit".
    if (!occKeyword.test(str) && (!bareRest.test(lead.rest) || !hasAll(named, lead.occs))) return null;
    if (namesMore.test(lead.rest)) {
      return { occs: union(lead.occs, OccMatcher.mentions(lead.rest)), rest: lead.rest };
    }
    return lead;
  }

  function lines(str) {
    const parts = str.split('\n');
    return parts.map((line, i) => block(i < parts.length - 1 ? line + '\n' : line));
  }

  // Index just past the close tag of the block opened before start, or -1 when it never closes
  // (or, for a paragraph or heading, when another block opens first).
  function blockEnd(html, name, start) {
    if (name !== 'li') {
      const close = findFrom(new RegExp(`</${name}\\s*>`, 'gi'), html, start);
      if (close === null) return -1;
      if (blockOpen.test(html.substring(start, close.index))) return -1;
      return close.index + close[0].length;
    }
    let depth = 1;
    let from = start;
    for (;;) {
      const m = findFrom(liTag, html, from);
      if (m === null) return -1;
      if (m[1] === '') depth++;
      else depth--;
      if (depth === 0) return m.index + m[0].length;
      from = m.index + m[0].length;
    }
  }

  // Splits html into chunks whose raw text joins back into exactly html.
  function tokenize(html) {
    const out = [];
    let pos = 0;
    let from = 0;
    function flush(to) {
      if (to > pos) out.push(plain(html.substring(pos, to)));
    }
    for (;;) {
      const m = findFrom(tag, html, from);
      if (m === null) break;
      const closing = m[1].length > 0;
      const name = m[2].toLowerCase();
      const next = m.index + m[0].length;
      if (name === 'ul' || name === 'ol') {
        flush(m.index);
        out.push(plain(m[0]));
        pos = next;
        from = next;
      } else if (closing) {
        from = next;
      } else {
        const end = blockEnd(html, name, next);
        if (end < 0) {
          from = next;
        } else {
          flush(m.index);
          const closeStart = html.lastIndexOf('</', end - 1);
          const inner = html.substring(next, closeStart);
          if (br.test(inner) && !nested.test(inner)) {
            // Lines separated by <br> are blocks of their own.
            out.push(plain(m[0]));
            let segStart = 0;
            for (const b of inner.matchAll(brAll)) {
              out.push(block(inner.substring(segStart, b.index + b[0].length)));
              segStart = b.index + b[0].length;
            }
            if (segStart < inner.length) out.push(block(inner.substring(segStart)));
            out.push(plain(html.substring(closeStart, end)));
          } else {
            out.push(block(html.substring(m.index, end)));
          }
          pos = end;
          from = end;
        }
      }
    }
    flush(html.length);
    return out;
  }

  // Returns {html, hidden: Set<number>}. An unknown myOcc (null) leaves the post alone.
  function post(html, myOccIn) {
    const unchanged = { html, hidden: new Set() };
    const myOcc = OccMatcher.toOcc(myOccIn);
    if (myOcc === null) return unchanged;
    const chunks = !tagStart.test(html) ? lines(html) : tokenize(html);
    // A bare "Group N" only marks a block when the post names that OCC somewhere.
    const named = OccMatcher.mentions(OccMatcher.stripHtml(html.replace(nbsp, ' ')));
    const info = chunks.map((c) => (c.kind === 'block' ? markerOf(c.text, named) : null));
    const markers = [];
    info.forEach((x, i) => {
      if (x !== null) markers.push(i);
    });
    if (markers.length === 0) return unchanged;

    const drop = new Array(chunks.length).fill(false);
    const hidden = new Set();
    markers.forEach((k, n) => {
      const lead = info[k];
      const end = n + 1 < markers.length ? markers[n + 1] : chunks.length;
      if (!lead.occs.has(myOcc)) {
        let cut = false;
        for (let i = k; i < end; i++) {
          const c = chunks[i];
          if (c.kind === 'block') {
            if (names(myOcc, c.text)) continue;
          } else {
            const t = OccMatcher.stripHtml(c.raw.replace(nbsp, ' '));
            if ((t === '' && !media.test(c.raw)) || names(myOcc, t)) continue;
          }
          drop[i] = true;
          cut = true;
        }
        if (cut) for (const o of lead.occs) hidden.add(o);
      }
    });
    if (!drop.some((d) => d)) return unchanged;
    let kept = '';
    chunks.forEach((c, i) => {
      if (!drop[i]) kept += c.raw;
    });
    return { html: kept, hidden };
  }

  return Object.freeze({ post });
})();
