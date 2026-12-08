import {
  css,
  html,
  javascript
} from "./chunks/chunk-D4GJKSF7.js";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completeFromList,
  completionKeymap,
  ifNotIn,
  insertBracket,
  snippet,
  snippetCompletion
} from "./chunks/chunk-VOMURBBD.js";
import {
  Annotation,
  ChangeDesc,
  ChangeSet,
  CharCategory,
  Compartment,
  ContextTracker,
  Decoration,
  Direction,
  EditorSelection,
  EditorState,
  EditorView,
  ExternalTokenizer,
  Facet,
  GutterMarker,
  HighlightStyle,
  IndentContext,
  IterMode,
  LRLanguage,
  LRParser,
  LanguageSupport,
  NodeProp,
  NodeWeakMap,
  Prec,
  RangeSet,
  RangeSetBuilder,
  StateEffect,
  StateField,
  Text,
  Transaction,
  ViewPlugin,
  WidgetType,
  activateHover,
  bracketMatching,
  codeFolding,
  codePointAt,
  codePointSize,
  combineConfig,
  continuedIndent,
  countColumn,
  crelt,
  crosshairCursor,
  defaultHighlightStyle,
  delimitedIndent,
  drawSelection,
  dropCursor,
  findClusterBreak,
  foldAll,
  foldGutter,
  foldInside,
  foldKeymap,
  foldNodeProp,
  fromCodePoint,
  getDialog,
  getIndentUnit,
  getIndentation,
  getPanel,
  gutter,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  highlightWhitespace,
  hoverTooltip,
  indentNodeProp,
  indentOnInput,
  indentString,
  indentUnit,
  keymap,
  lineNumbers,
  matchBrackets,
  rectangularSelection,
  runScopeHandlers,
  showDialog,
  showPanel,
  showTooltip,
  styleTags,
  syntaxHighlighting,
  syntaxTree,
  tags,
  unfoldAll
} from "./chunks/chunk-JUWOFYCQ.js";

// node_modules/@codemirror/commands/dist/index.js
var toggleComment = (target) => {
  let { state } = target, line = state.doc.lineAt(state.selection.main.from), config = getConfig(target.state, line.from);
  return config.line ? toggleLineComment(target) : config.block ? toggleBlockCommentByLine(target) : false;
};
function command(f, option) {
  return ({ state, dispatch }) => {
    if (state.readOnly)
      return false;
    let tr = f(option, state);
    if (!tr)
      return false;
    dispatch(state.update(tr));
    return true;
  };
}
var toggleLineComment = /* @__PURE__ */ command(
  changeLineComment,
  0
  /* CommentOption.Toggle */
);
var toggleBlockComment = /* @__PURE__ */ command(
  changeBlockComment,
  0
  /* CommentOption.Toggle */
);
var toggleBlockCommentByLine = /* @__PURE__ */ command(
  (o, s) => changeBlockComment(o, s, selectedLineRanges(s)),
  0
  /* CommentOption.Toggle */
);
function getConfig(state, pos) {
  let data = state.languageDataAt("commentTokens", pos, 1);
  return data.length ? data[0] : {};
}
var SearchMargin = 50;
function findBlockComment(state, { open, close }, from, to) {
  let textBefore = state.sliceDoc(from - SearchMargin, from);
  let textAfter = state.sliceDoc(to, to + SearchMargin);
  let spaceBefore = /\s*$/.exec(textBefore)[0].length, spaceAfter = /^\s*/.exec(textAfter)[0].length;
  let beforeOff = textBefore.length - spaceBefore;
  if (textBefore.slice(beforeOff - open.length, beforeOff) == open && textAfter.slice(spaceAfter, spaceAfter + close.length) == close) {
    return {
      open: { pos: from - spaceBefore, margin: spaceBefore && 1 },
      close: { pos: to + spaceAfter, margin: spaceAfter && 1 }
    };
  }
  let startText, endText;
  if (to - from <= 2 * SearchMargin) {
    startText = endText = state.sliceDoc(from, to);
  } else {
    startText = state.sliceDoc(from, from + SearchMargin);
    endText = state.sliceDoc(to - SearchMargin, to);
  }
  let startSpace = /^\s*/.exec(startText)[0].length, endSpace = /\s*$/.exec(endText)[0].length;
  let endOff = endText.length - endSpace - close.length;
  if (startText.slice(startSpace, startSpace + open.length) == open && endText.slice(endOff, endOff + close.length) == close) {
    return {
      open: {
        pos: from + startSpace + open.length,
        margin: /\s/.test(startText.charAt(startSpace + open.length)) ? 1 : 0
      },
      close: {
        pos: to - endSpace - close.length,
        margin: /\s/.test(endText.charAt(endOff - 1)) ? 1 : 0
      }
    };
  }
  return null;
}
function selectedLineRanges(state) {
  let ranges = [];
  for (let r of state.selection.ranges) {
    let fromLine = state.doc.lineAt(r.from);
    let toLine = r.to <= fromLine.to ? fromLine : state.doc.lineAt(r.to);
    if (toLine.from > fromLine.from && toLine.from == r.to)
      toLine = r.to == fromLine.to + 1 ? fromLine : state.doc.lineAt(r.to - 1);
    let last = ranges.length - 1;
    if (last >= 0 && ranges[last].to > fromLine.from)
      ranges[last].to = toLine.to;
    else
      ranges.push({ from: fromLine.from + /^\s*/.exec(fromLine.text)[0].length, to: toLine.to });
  }
  return ranges;
}
function changeBlockComment(option, state, ranges = state.selection.ranges) {
  let tokens = ranges.map((r) => getConfig(state, r.from).block);
  if (!tokens.every((c) => c))
    return null;
  let comments = ranges.map((r, i) => findBlockComment(state, tokens[i], r.from, r.to));
  if (option != 2 && !comments.every((c) => c)) {
    return { changes: state.changes(ranges.map((range, i) => {
      if (comments[i])
        return [];
      return [{ from: range.from, insert: tokens[i].open + " " }, { from: range.to, insert: " " + tokens[i].close }];
    })) };
  } else if (option != 1 && comments.some((c) => c)) {
    let changes = [];
    for (let i = 0, comment; i < comments.length; i++)
      if (comment = comments[i]) {
        let token = tokens[i], { open, close } = comment;
        changes.push({ from: open.pos - token.open.length, to: open.pos + open.margin }, { from: close.pos - close.margin, to: close.pos + token.close.length });
      }
    return { changes };
  }
  return null;
}
function changeLineComment(option, state, ranges = state.selection.ranges) {
  let lines = [];
  let prevLine = -1;
  ranges: for (let { from, to } of ranges) {
    let startI = lines.length, minIndent = 1e9, token;
    for (let pos = from; pos <= to; ) {
      let line = state.doc.lineAt(pos);
      if (token == void 0) {
        token = getConfig(state, line.from).line;
        if (!token)
          continue ranges;
      }
      if (line.from > prevLine && (from == to || to > line.from)) {
        prevLine = line.from;
        let indent2 = /^\s*/.exec(line.text)[0].length;
        let empty2 = indent2 == line.length;
        let comment = line.text.slice(indent2, indent2 + token.length) == token ? indent2 : -1;
        if (indent2 < line.text.length && indent2 < minIndent)
          minIndent = indent2;
        lines.push({ line, comment, token, indent: indent2, empty: empty2, single: false });
      }
      pos = line.to + 1;
    }
    if (minIndent < 1e9) {
      for (let i = startI; i < lines.length; i++)
        if (lines[i].indent < lines[i].line.text.length)
          lines[i].indent = minIndent;
    }
    if (lines.length == startI + 1)
      lines[startI].single = true;
  }
  if (option != 2 && lines.some((l) => l.comment < 0 && (!l.empty || l.single))) {
    let changes = [];
    for (let { line, token, indent: indent2, empty: empty2, single } of lines)
      if (single || !empty2)
        changes.push({ from: line.from + indent2, insert: token + " " });
    let changeSet = state.changes(changes);
    return { changes: changeSet, selection: state.selection.map(changeSet, 1) };
  } else if (option != 1 && lines.some((l) => l.comment >= 0)) {
    let changes = [];
    for (let { line, comment, token } of lines)
      if (comment >= 0) {
        let from = line.from + comment, to = from + token.length;
        if (line.text[to - line.from] == " ")
          to++;
        changes.push({ from, to });
      }
    return { changes };
  }
  return null;
}
var fromHistory = /* @__PURE__ */ Annotation.define();
var isolateHistory = /* @__PURE__ */ Annotation.define();
var invertedEffects = /* @__PURE__ */ Facet.define();
var historyConfig = /* @__PURE__ */ Facet.define({
  combine(configs) {
    return combineConfig(configs, {
      minDepth: 100,
      newGroupDelay: 500,
      joinToEvent: (_t, isAdjacent2) => isAdjacent2
    }, {
      minDepth: Math.max,
      newGroupDelay: Math.min,
      joinToEvent: (a, b) => (tr, adj) => a(tr, adj) || b(tr, adj)
    });
  }
});
var historyField_ = /* @__PURE__ */ StateField.define({
  create() {
    return HistoryState.empty;
  },
  update(state, tr) {
    let config = tr.state.facet(historyConfig);
    let fromHist = tr.annotation(fromHistory);
    if (fromHist) {
      let item = HistEvent.fromTransaction(tr, fromHist.selection), from = fromHist.side;
      let other = from == 0 ? state.undone : state.done;
      if (item)
        other = updateBranch(other, other.length, config.minDepth, item);
      else
        other = addSelection(other, tr.startState.selection);
      return new HistoryState(from == 0 ? fromHist.rest : other, from == 0 ? other : fromHist.rest);
    }
    let isolate = tr.annotation(isolateHistory);
    if (isolate == "full" || isolate == "before")
      state = state.isolate();
    if (tr.annotation(Transaction.addToHistory) === false)
      return !tr.changes.empty ? state.addMapping(tr.changes.desc) : state;
    let event = HistEvent.fromTransaction(tr);
    let time = tr.annotation(Transaction.time), userEvent = tr.annotation(Transaction.userEvent);
    if (event)
      state = state.addChanges(event, time, userEvent, config, tr);
    else if (tr.selection)
      state = state.addSelection(tr.startState.selection, time, userEvent, config.newGroupDelay);
    if (isolate == "full" || isolate == "after")
      state = state.isolate();
    return state;
  },
  toJSON(value) {
    return { done: value.done.map((e) => e.toJSON()), undone: value.undone.map((e) => e.toJSON()) };
  },
  fromJSON(json2) {
    return new HistoryState(json2.done.map(HistEvent.fromJSON), json2.undone.map(HistEvent.fromJSON));
  }
});
function history(config = {}) {
  return [
    historyField_,
    historyConfig.of(config),
    EditorView.domEventHandlers({
      beforeinput(e, view2) {
        let command2 = e.inputType == "historyUndo" ? undo : e.inputType == "historyRedo" ? redo : null;
        if (!command2)
          return false;
        e.preventDefault();
        return command2(view2);
      }
    })
  ];
}
function cmd(side, selection2) {
  return function({ state, dispatch }) {
    if (!selection2 && state.readOnly)
      return false;
    let historyState = state.field(historyField_, false);
    if (!historyState)
      return false;
    let tr = historyState.pop(side, state, selection2);
    if (!tr)
      return false;
    dispatch(tr);
    return true;
  };
}
var undo = /* @__PURE__ */ cmd(0, false);
var redo = /* @__PURE__ */ cmd(1, false);
var undoSelection = /* @__PURE__ */ cmd(0, true);
var redoSelection = /* @__PURE__ */ cmd(1, true);
var HistEvent = class _HistEvent {
  constructor(changes, effects, mapped, startSelection, selectionsAfter) {
    this.changes = changes;
    this.effects = effects;
    this.mapped = mapped;
    this.startSelection = startSelection;
    this.selectionsAfter = selectionsAfter;
  }
  setSelAfter(after) {
    return new _HistEvent(this.changes, this.effects, this.mapped, this.startSelection, after);
  }
  toJSON() {
    var _a, _b, _c;
    return {
      changes: (_a = this.changes) === null || _a === void 0 ? void 0 : _a.toJSON(),
      mapped: (_b = this.mapped) === null || _b === void 0 ? void 0 : _b.toJSON(),
      startSelection: (_c = this.startSelection) === null || _c === void 0 ? void 0 : _c.toJSON(),
      selectionsAfter: this.selectionsAfter.map((s) => s.toJSON())
    };
  }
  static fromJSON(json2) {
    return new _HistEvent(json2.changes && ChangeSet.fromJSON(json2.changes), [], json2.mapped && ChangeDesc.fromJSON(json2.mapped), json2.startSelection && EditorSelection.fromJSON(json2.startSelection), json2.selectionsAfter.map(EditorSelection.fromJSON));
  }
  // This does not check `addToHistory` and such, it assumes the
  // transaction needs to be converted to an item. Returns null when
  // there are no changes or effects in the transaction.
  static fromTransaction(tr, selection2) {
    let effects = none;
    for (let invert of tr.startState.facet(invertedEffects)) {
      let result = invert(tr);
      if (result.length)
        effects = effects.concat(result);
    }
    if (!effects.length && tr.changes.empty)
      return null;
    return new _HistEvent(tr.changes.invert(tr.startState.doc), effects, void 0, selection2 || tr.startState.selection, none);
  }
  static selection(selections) {
    return new _HistEvent(void 0, none, void 0, void 0, selections);
  }
};
function updateBranch(branch, to, maxLen, newEvent) {
  let start = to + 1 > maxLen + 20 ? to - maxLen - 1 : 0;
  let newBranch = branch.slice(start, to);
  newBranch.push(newEvent);
  return newBranch;
}
function isAdjacent(a, b) {
  let ranges = [], isAdjacent2 = false;
  a.iterChangedRanges((f, t) => ranges.push(f, t));
  b.iterChangedRanges((_f, _t, f, t) => {
    for (let i = 0; i < ranges.length; ) {
      let from = ranges[i++], to = ranges[i++];
      if (t >= from && f <= to)
        isAdjacent2 = true;
    }
  });
  return isAdjacent2;
}
function eqSelectionShape(a, b) {
  return a.ranges.length == b.ranges.length && a.ranges.filter((r, i) => r.empty != b.ranges[i].empty).length === 0;
}
function conc(a, b) {
  return !a.length ? b : !b.length ? a : a.concat(b);
}
var none = [];
var MaxSelectionsPerEvent = 200;
function addSelection(branch, selection2) {
  if (!branch.length) {
    return [HistEvent.selection([selection2])];
  } else {
    let lastEvent = branch[branch.length - 1];
    let sels = lastEvent.selectionsAfter.slice(Math.max(0, lastEvent.selectionsAfter.length - MaxSelectionsPerEvent));
    if (sels.length && sels[sels.length - 1].eq(selection2))
      return branch;
    sels.push(selection2);
    return updateBranch(branch, branch.length - 1, 1e9, lastEvent.setSelAfter(sels));
  }
}
function popSelection(branch) {
  let last = branch[branch.length - 1];
  let newBranch = branch.slice();
  newBranch[branch.length - 1] = last.setSelAfter(last.selectionsAfter.slice(0, last.selectionsAfter.length - 1));
  return newBranch;
}
function addMappingToBranch(branch, mapping) {
  if (!branch.length)
    return branch;
  let length = branch.length, selections = none;
  while (length) {
    let event = mapEvent(branch[length - 1], mapping, selections);
    if (event.changes && !event.changes.empty || event.effects.length) {
      let result = branch.slice(0, length);
      result[length - 1] = event;
      return result;
    } else {
      mapping = event.mapped;
      length--;
      selections = event.selectionsAfter;
    }
  }
  return selections.length ? [HistEvent.selection(selections)] : none;
}
function mapEvent(event, mapping, extraSelections) {
  let selections = conc(event.selectionsAfter.length ? event.selectionsAfter.map((s) => s.map(mapping)) : none, extraSelections);
  if (!event.changes)
    return HistEvent.selection(selections);
  let mappedChanges = event.changes.map(mapping), before = mapping.mapDesc(event.changes, true);
  let fullMapping = event.mapped ? event.mapped.composeDesc(before) : before;
  return new HistEvent(mappedChanges, StateEffect.mapEffects(event.effects, mapping), fullMapping, event.startSelection.map(before), selections);
}
var joinableUserEvent = /^(input\.type|delete)($|\.)/;
var HistoryState = class _HistoryState {
  constructor(done, undone, prevTime = 0, prevUserEvent = void 0) {
    this.done = done;
    this.undone = undone;
    this.prevTime = prevTime;
    this.prevUserEvent = prevUserEvent;
  }
  isolate() {
    return this.prevTime ? new _HistoryState(this.done, this.undone) : this;
  }
  addChanges(event, time, userEvent, config, tr) {
    let done = this.done, lastEvent = done[done.length - 1];
    if (lastEvent && lastEvent.changes && !lastEvent.changes.empty && event.changes && (!userEvent || joinableUserEvent.test(userEvent)) && (!lastEvent.selectionsAfter.length && time - this.prevTime < config.newGroupDelay && config.joinToEvent(tr, isAdjacent(lastEvent.changes, event.changes)) || // For compose (but not compose.start) events, always join with previous event
    userEvent == "input.type.compose")) {
      done = updateBranch(done, done.length - 1, config.minDepth, new HistEvent(event.changes.compose(lastEvent.changes), conc(StateEffect.mapEffects(event.effects, lastEvent.changes), lastEvent.effects), lastEvent.mapped, lastEvent.startSelection, none));
    } else {
      done = updateBranch(done, done.length, config.minDepth, event);
    }
    return new _HistoryState(done, none, time, userEvent);
  }
  addSelection(selection2, time, userEvent, newGroupDelay) {
    let last = this.done.length ? this.done[this.done.length - 1].selectionsAfter : none;
    if (last.length > 0 && time - this.prevTime < newGroupDelay && userEvent == this.prevUserEvent && userEvent && /^select($|\.)/.test(userEvent) && eqSelectionShape(last[last.length - 1], selection2))
      return this;
    return new _HistoryState(addSelection(this.done, selection2), this.undone, time, userEvent);
  }
  addMapping(mapping) {
    return new _HistoryState(addMappingToBranch(this.done, mapping), addMappingToBranch(this.undone, mapping), this.prevTime, this.prevUserEvent);
  }
  pop(side, state, onlySelection) {
    let branch = side == 0 ? this.done : this.undone;
    if (branch.length == 0)
      return null;
    let event = branch[branch.length - 1], selection2 = event.selectionsAfter[0] || (event.startSelection ? event.startSelection.map(event.changes.invertedDesc, 1) : state.selection);
    if (onlySelection && event.selectionsAfter.length) {
      return state.update({
        selection: event.selectionsAfter[event.selectionsAfter.length - 1],
        annotations: fromHistory.of({ side, rest: popSelection(branch), selection: selection2 }),
        userEvent: side == 0 ? "select.undo" : "select.redo",
        scrollIntoView: true
      });
    } else if (!event.changes) {
      return null;
    } else {
      let rest = branch.length == 1 ? none : branch.slice(0, branch.length - 1);
      if (event.mapped)
        rest = addMappingToBranch(rest, event.mapped);
      return state.update({
        changes: event.changes,
        selection: event.startSelection,
        effects: event.effects,
        annotations: fromHistory.of({ side, rest, selection: selection2 }),
        filter: false,
        userEvent: side == 0 ? "undo" : "redo",
        scrollIntoView: true
      });
    }
  }
};
HistoryState.empty = /* @__PURE__ */ new HistoryState(none, none);
var historyKeymap = [
  { key: "Mod-z", run: undo, preventDefault: true },
  { key: "Mod-y", mac: "Mod-Shift-z", run: redo, preventDefault: true },
  { linux: "Ctrl-Shift-z", run: redo, preventDefault: true },
  { key: "Mod-u", run: undoSelection, preventDefault: true },
  { key: "Alt-u", mac: "Mod-Shift-u", run: redoSelection, preventDefault: true }
];
function updateSel(sel, by) {
  return EditorSelection.create(sel.ranges.map(by), sel.mainIndex);
}
function setSel(state, selection2) {
  return state.update({ selection: selection2, scrollIntoView: true, userEvent: "select" });
}
function moveSel({ state, dispatch }, how) {
  let selection2 = updateSel(state.selection, how);
  if (selection2.eq(state.selection, true))
    return false;
  dispatch(setSel(state, selection2));
  return true;
}
function rangeEnd(range, forward) {
  return EditorSelection.cursor(forward ? range.to : range.from);
}
function cursorByChar(view2, forward) {
  return moveSel(view2, (range) => range.empty ? view2.moveByChar(range, forward) : rangeEnd(range, forward));
}
function ltrAtCursor(view2) {
  return view2.textDirectionAt(view2.state.selection.main.head) == Direction.LTR;
}
var cursorCharLeft = (view2) => cursorByChar(view2, !ltrAtCursor(view2));
var cursorCharRight = (view2) => cursorByChar(view2, ltrAtCursor(view2));
function cursorByGroup(view2, forward) {
  return moveSel(view2, (range) => range.empty ? view2.moveByGroup(range, forward) : rangeEnd(range, forward));
}
var cursorGroupLeft = (view2) => cursorByGroup(view2, !ltrAtCursor(view2));
var cursorGroupRight = (view2) => cursorByGroup(view2, ltrAtCursor(view2));
var segmenter = typeof Intl != "undefined" && Intl.Segmenter ? /* @__PURE__ */ new Intl.Segmenter(void 0, { granularity: "word" }) : null;
function interestingNode(state, node, bracketProp) {
  if (node.type.prop(bracketProp))
    return true;
  let len = node.to - node.from;
  return len && (len > 2 || /[^\s,.;:]/.test(state.sliceDoc(node.from, node.to))) || node.firstChild;
}
function moveBySyntax(state, start, forward) {
  let pos = syntaxTree(state).resolveInner(start.head);
  let bracketProp = forward ? NodeProp.closedBy : NodeProp.openedBy;
  for (let at = start.head; ; ) {
    let next = forward ? pos.childAfter(at) : pos.childBefore(at);
    if (!next)
      break;
    if (interestingNode(state, next, bracketProp))
      pos = next;
    else
      at = forward ? next.to : next.from;
  }
  let bracket = pos.type.prop(bracketProp), match, newPos;
  if (bracket && (match = forward ? matchBrackets(state, pos.from, 1) : matchBrackets(state, pos.to, -1)) && match.matched)
    newPos = forward ? match.end.to : match.end.from;
  else
    newPos = forward ? pos.to : pos.from;
  return EditorSelection.cursor(newPos, forward ? -1 : 1);
}
var cursorSyntaxLeft = (view2) => moveSel(view2, (range) => moveBySyntax(view2.state, range, !ltrAtCursor(view2)));
var cursorSyntaxRight = (view2) => moveSel(view2, (range) => moveBySyntax(view2.state, range, ltrAtCursor(view2)));
function cursorByLine(view2, forward) {
  return moveSel(view2, (range) => {
    if (!range.empty)
      return rangeEnd(range, forward);
    let moved = view2.moveVertically(range, forward);
    return moved.head != range.head ? moved : view2.moveToLineBoundary(range, forward);
  });
}
var cursorLineUp = (view2) => cursorByLine(view2, false);
var cursorLineDown = (view2) => cursorByLine(view2, true);
function pageInfo(view2) {
  let selfScroll = view2.scrollDOM.clientHeight < view2.scrollDOM.scrollHeight - 2;
  let marginTop = 0, marginBottom = 0, height;
  if (selfScroll) {
    for (let source of view2.state.facet(EditorView.scrollMargins)) {
      let margins = source(view2);
      if (margins === null || margins === void 0 ? void 0 : margins.top)
        marginTop = Math.max(margins === null || margins === void 0 ? void 0 : margins.top, marginTop);
      if (margins === null || margins === void 0 ? void 0 : margins.bottom)
        marginBottom = Math.max(margins === null || margins === void 0 ? void 0 : margins.bottom, marginBottom);
    }
    height = view2.scrollDOM.clientHeight - marginTop - marginBottom;
  } else {
    height = (view2.dom.ownerDocument.defaultView || window).innerHeight;
  }
  return {
    marginTop,
    marginBottom,
    selfScroll,
    height: Math.max(view2.defaultLineHeight, height - 5)
  };
}
function cursorByPage(view2, forward) {
  let page = pageInfo(view2);
  let { state } = view2, selection2 = updateSel(state.selection, (range) => {
    return range.empty ? view2.moveVertically(range, forward, page.height) : rangeEnd(range, forward);
  });
  if (selection2.eq(state.selection))
    return false;
  let effect;
  if (page.selfScroll) {
    let startPos = view2.coordsAtPos(state.selection.main.head);
    let scrollRect = view2.scrollDOM.getBoundingClientRect();
    let scrollTop = scrollRect.top + page.marginTop, scrollBottom = scrollRect.bottom - page.marginBottom;
    if (startPos && startPos.top > scrollTop && startPos.bottom < scrollBottom)
      effect = EditorView.scrollIntoView(selection2.main.head, { y: "start", yMargin: startPos.top - scrollTop });
  }
  view2.dispatch(setSel(state, selection2), { effects: effect });
  return true;
}
var cursorPageUp = (view2) => cursorByPage(view2, false);
var cursorPageDown = (view2) => cursorByPage(view2, true);
function moveByLineBoundary(view2, start, forward) {
  let line = view2.lineBlockAt(start.head), moved = view2.moveToLineBoundary(start, forward);
  if (moved.head == start.head && moved.head != (forward ? line.to : line.from))
    moved = view2.moveToLineBoundary(start, forward, false);
  if (!forward && moved.head == line.from && line.length) {
    let space2 = /^\s*/.exec(view2.state.sliceDoc(line.from, Math.min(line.from + 100, line.to)))[0].length;
    if (space2 && start.head != line.from + space2)
      moved = EditorSelection.cursor(line.from + space2);
  }
  return moved;
}
var cursorLineBoundaryForward = (view2) => moveSel(view2, (range) => moveByLineBoundary(view2, range, true));
var cursorLineBoundaryBackward = (view2) => moveSel(view2, (range) => moveByLineBoundary(view2, range, false));
var cursorLineBoundaryLeft = (view2) => moveSel(view2, (range) => moveByLineBoundary(view2, range, !ltrAtCursor(view2)));
var cursorLineBoundaryRight = (view2) => moveSel(view2, (range) => moveByLineBoundary(view2, range, ltrAtCursor(view2)));
var cursorLineStart = (view2) => moveSel(view2, (range) => view2.moveToLineBoundary(range, false, false));
var cursorLineEnd = (view2) => moveSel(view2, (range) => view2.moveToLineBoundary(range, true, false));
function toMatchingBracket(state, dispatch, extend) {
  let found = false, selection2 = updateSel(state.selection, (range) => {
    let matching = matchBrackets(state, range.head, -1) || matchBrackets(state, range.head, 1) || range.head > 0 && matchBrackets(state, range.head - 1, 1) || range.head < state.doc.length && matchBrackets(state, range.head + 1, -1);
    if (!matching || !matching.end)
      return range;
    found = true;
    let head = matching.start.from == range.head ? matching.end.to : matching.end.from;
    return extend ? EditorSelection.range(range.anchor, head) : EditorSelection.cursor(head);
  });
  if (!found)
    return false;
  dispatch(setSel(state, selection2));
  return true;
}
var cursorMatchingBracket = ({ state, dispatch }) => toMatchingBracket(state, dispatch, false);
function extendSel(target, forward, how) {
  let selection2 = updateSel(target.state.selection, (range) => {
    if (range.undirectional && range.head >= range.anchor != forward)
      range = EditorSelection.range(range.head, range.anchor);
    let head = how(range);
    return EditorSelection.range(range.anchor, head.head, head.goalColumn, head.bidiLevel || void 0, head.assoc);
  });
  if (selection2.eq(target.state.selection))
    return false;
  target.dispatch(setSel(target.state, selection2));
  return true;
}
function selectByChar(view2, forward) {
  return extendSel(view2, forward, (range) => view2.moveByChar(range, forward));
}
var selectCharLeft = (view2) => selectByChar(view2, !ltrAtCursor(view2));
var selectCharRight = (view2) => selectByChar(view2, ltrAtCursor(view2));
function selectByGroup(view2, forward) {
  return extendSel(view2, forward, (range) => view2.moveByGroup(range, forward));
}
var selectGroupLeft = (view2) => selectByGroup(view2, !ltrAtCursor(view2));
var selectGroupRight = (view2) => selectByGroup(view2, ltrAtCursor(view2));
var selectSyntaxLeft = (view2) => {
  let forward = !ltrAtCursor(view2);
  return extendSel(view2, forward, (range) => moveBySyntax(view2.state, range, forward));
};
var selectSyntaxRight = (view2) => {
  let forward = ltrAtCursor(view2);
  return extendSel(view2, forward, (range) => moveBySyntax(view2.state, range, forward));
};
function selectByLine(view2, forward) {
  return extendSel(view2, forward, (range) => view2.moveVertically(range, forward));
}
var selectLineUp = (view2) => selectByLine(view2, false);
var selectLineDown = (view2) => selectByLine(view2, true);
function selectByPage(view2, forward) {
  return extendSel(view2, forward, (range) => view2.moveVertically(range, forward, pageInfo(view2).height));
}
var selectPageUp = (view2) => selectByPage(view2, false);
var selectPageDown = (view2) => selectByPage(view2, true);
var selectLineBoundaryForward = (view2) => extendSel(view2, true, (range) => moveByLineBoundary(view2, range, true));
var selectLineBoundaryBackward = (view2) => extendSel(view2, false, (range) => moveByLineBoundary(view2, range, false));
var selectLineBoundaryLeft = (view2) => {
  let forward = !ltrAtCursor(view2);
  return extendSel(view2, forward, (range) => moveByLineBoundary(view2, range, forward));
};
var selectLineBoundaryRight = (view2) => {
  let forward = ltrAtCursor(view2);
  return extendSel(view2, forward, (range) => moveByLineBoundary(view2, range, forward));
};
var selectLineStart = (view2) => extendSel(view2, false, (range) => EditorSelection.cursor(view2.lineBlockAt(range.head).from));
var selectLineEnd = (view2) => extendSel(view2, true, (range) => EditorSelection.cursor(view2.lineBlockAt(range.head).to));
var cursorDocStart = ({ state, dispatch }) => {
  dispatch(setSel(state, { anchor: 0 }));
  return true;
};
var cursorDocEnd = ({ state, dispatch }) => {
  dispatch(setSel(state, { anchor: state.doc.length }));
  return true;
};
var selectDocStart = ({ state, dispatch }) => {
  dispatch(setSel(state, { anchor: state.selection.main.anchor, head: 0 }));
  return true;
};
var selectDocEnd = ({ state, dispatch }) => {
  dispatch(setSel(state, { anchor: state.selection.main.anchor, head: state.doc.length }));
  return true;
};
var selectAll = ({ state, dispatch }) => {
  dispatch(state.update({ selection: { anchor: 0, head: state.doc.length }, userEvent: "select" }));
  return true;
};
var selectLine = ({ state, dispatch }) => {
  let ranges = selectedLineBlocks(state).map(({ from, to }) => EditorSelection.undirectionalRange(from, Math.min(to + 1, state.doc.length)));
  dispatch(state.update({ selection: EditorSelection.create(ranges), userEvent: "select" }));
  return true;
};
var selectParentSyntax = ({ state, dispatch }) => {
  let selection2 = updateSel(state.selection, (range) => {
    let tree = syntaxTree(state), stack = tree.resolveStack(range.from, 1);
    if (range.empty) {
      let stackBefore = tree.resolveStack(range.from, -1);
      if (stackBefore.node.from >= stack.node.from && stackBefore.node.to <= stack.node.to)
        stack = stackBefore;
    }
    for (let cur = stack; cur; cur = cur.next) {
      let { node } = cur;
      if ((node.from < range.from && node.to >= range.to || node.to > range.to && node.from <= range.from) && cur.next)
        return EditorSelection.undirectionalRange(node.from, node.to);
    }
    return range;
  });
  if (selection2.eq(state.selection))
    return false;
  dispatch(setSel(state, selection2));
  return true;
};
function addCursorVertically(view2, forward) {
  let { state } = view2, sel = state.selection, ranges = state.selection.ranges.slice();
  for (let range of state.selection.ranges) {
    let line = state.doc.lineAt(range.head);
    if (forward ? line.to < view2.state.doc.length : line.from > 0)
      for (let cur = range; ; ) {
        let next = view2.moveVertically(cur, forward);
        if (next.head < line.from || next.head > line.to) {
          if (!ranges.some((r) => r.head == next.head))
            ranges.push(next);
          break;
        } else if (next.head == cur.head) {
          break;
        } else {
          cur = next;
        }
      }
  }
  if (ranges.length == sel.ranges.length)
    return false;
  view2.dispatch(setSel(state, EditorSelection.create(ranges, ranges.length - 1)));
  return true;
}
var addCursorAbove = (view2) => addCursorVertically(view2, false);
var addCursorBelow = (view2) => addCursorVertically(view2, true);
var simplifySelection = ({ state, dispatch }) => {
  let cur = state.selection, selection2 = null;
  if (cur.ranges.length > 1)
    selection2 = EditorSelection.create([cur.main]);
  else if (!cur.main.empty)
    selection2 = EditorSelection.create([EditorSelection.cursor(cur.main.head)]);
  if (!selection2)
    return false;
  dispatch(setSel(state, selection2));
  return true;
};
function deleteBy(target, by) {
  if (target.state.readOnly)
    return false;
  let event = "delete.selection", { state } = target;
  let changes = state.changeByRange((range) => {
    let { from, to } = range;
    if (from == to) {
      let towards = by(range);
      if (towards < from) {
        event = "delete.backward";
        towards = skipAtomic(target, towards, false);
      } else if (towards > from) {
        event = "delete.forward";
        towards = skipAtomic(target, towards, true);
      }
      from = Math.min(from, towards);
      to = Math.max(to, towards);
    } else {
      from = skipAtomic(target, from, false);
      to = skipAtomic(target, to, true);
    }
    return from == to ? { range } : { changes: { from, to }, range: EditorSelection.cursor(from, from < range.head ? -1 : 1) };
  });
  if (changes.changes.empty)
    return false;
  target.dispatch(state.update(changes, {
    scrollIntoView: true,
    userEvent: event,
    effects: event == "delete.selection" ? EditorView.announce.of(state.phrase("Selection deleted")) : void 0
  }));
  return true;
}
function skipAtomic(target, pos, forward) {
  if (target instanceof EditorView)
    for (let ranges of target.state.facet(EditorView.atomicRanges).map((f) => f(target)))
      ranges.between(pos, pos, (from, to) => {
        if (from < pos && to > pos)
          pos = forward ? to : from;
      });
  return pos;
}
var deleteByChar = (target, forward, byIndentUnit) => deleteBy(target, (range) => {
  let pos = range.from, { state } = target, line = state.doc.lineAt(pos), before, targetPos;
  if (byIndentUnit && !forward && pos > line.from && pos < line.from + 200 && !/[^ \t]/.test(before = line.text.slice(0, pos - line.from))) {
    if (before[before.length - 1] == "	")
      return pos - 1;
    let col = countColumn(before, state.tabSize), drop = col % getIndentUnit(state) || getIndentUnit(state);
    for (let i = 0; i < drop && before[before.length - 1 - i] == " "; i++)
      pos--;
    targetPos = pos;
  } else {
    targetPos = findClusterBreak(line.text, pos - line.from, forward, forward) + line.from;
    if (targetPos == pos && line.number != (forward ? state.doc.lines : 1))
      targetPos += forward ? 1 : -1;
    else if (!forward && /[\ufe00-\ufe0f]/.test(line.text.slice(targetPos - line.from, pos - line.from)))
      targetPos = findClusterBreak(line.text, targetPos - line.from, false, false) + line.from;
  }
  return targetPos;
});
var deleteCharBackward = (view2) => deleteByChar(view2, false, true);
var deleteCharForward = (view2) => deleteByChar(view2, true, false);
var deleteByGroup = (target, forward) => deleteBy(target, (range) => {
  let pos = range.head, { state } = target, line = state.doc.lineAt(pos);
  let categorize = state.charCategorizer(pos);
  for (let cat = null; ; ) {
    if (pos == (forward ? line.to : line.from)) {
      if (pos == range.head && line.number != (forward ? state.doc.lines : 1))
        pos += forward ? 1 : -1;
      break;
    }
    let next = findClusterBreak(line.text, pos - line.from, forward) + line.from;
    let nextChar = line.text.slice(Math.min(pos, next) - line.from, Math.max(pos, next) - line.from);
    let nextCat = categorize(nextChar);
    if (cat != null && nextCat != cat)
      break;
    if (nextChar != " " || pos != range.head)
      cat = nextCat;
    pos = next;
  }
  return pos;
});
var deleteGroupBackward = (target) => deleteByGroup(target, false);
var deleteGroupForward = (target) => deleteByGroup(target, true);
var deleteToLineEnd = (view2) => deleteBy(view2, (range) => {
  let lineEnd = view2.lineBlockAt(range.head).to;
  return range.head < lineEnd ? lineEnd : Math.min(view2.state.doc.length, range.head + 1);
});
var deleteLineBoundaryBackward = (view2) => deleteBy(view2, (range) => {
  let lineStart = view2.moveToLineBoundary(range, false).head;
  return range.head > lineStart ? lineStart : Math.max(0, range.head - 1);
});
var deleteLineBoundaryForward = (view2) => deleteBy(view2, (range) => {
  let lineStart = view2.moveToLineBoundary(range, true).head;
  return range.head < lineStart ? lineStart : Math.min(view2.state.doc.length, range.head + 1);
});
var splitLine = ({ state, dispatch }) => {
  if (state.readOnly)
    return false;
  let changes = state.changeByRange((range) => {
    return {
      changes: { from: range.from, to: range.to, insert: Text.of(["", ""]) },
      range: EditorSelection.cursor(range.from)
    };
  });
  dispatch(state.update(changes, { scrollIntoView: true, userEvent: "input" }));
  return true;
};
var transposeChars = ({ state, dispatch }) => {
  if (state.readOnly)
    return false;
  let changes = state.changeByRange((range) => {
    if (!range.empty || range.from == 0 || range.from == state.doc.length)
      return { range };
    let pos = range.from, line = state.doc.lineAt(pos);
    let from = pos == line.from ? pos - 1 : findClusterBreak(line.text, pos - line.from, false) + line.from;
    let to = pos == line.to ? pos + 1 : findClusterBreak(line.text, pos - line.from, true) + line.from;
    return {
      changes: { from, to, insert: state.doc.slice(pos, to).append(state.doc.slice(from, pos)) },
      range: EditorSelection.cursor(to)
    };
  });
  if (changes.changes.empty)
    return false;
  dispatch(state.update(changes, { scrollIntoView: true, userEvent: "move.character" }));
  return true;
};
function selectedLineBlocks(state) {
  let blocks = [], upto = -1;
  for (let range of state.selection.ranges) {
    let startLine = state.doc.lineAt(range.from), endLine = state.doc.lineAt(range.to);
    if (!range.empty && range.to == endLine.from)
      endLine = state.doc.lineAt(range.to - 1);
    if (upto >= startLine.number) {
      let prev = blocks[blocks.length - 1];
      prev.to = endLine.to;
      prev.ranges.push(range);
    } else {
      blocks.push({ from: startLine.from, to: endLine.to, ranges: [range] });
    }
    upto = endLine.number + 1;
  }
  return blocks;
}
function moveLine(state, dispatch, forward) {
  if (state.readOnly)
    return false;
  let changes = [], ranges = [];
  for (let block of selectedLineBlocks(state)) {
    if (forward ? block.to == state.doc.length : block.from == 0)
      continue;
    let nextLine = state.doc.lineAt(forward ? block.to + 1 : block.from - 1);
    let size = nextLine.length + 1;
    if (forward) {
      changes.push({ from: block.to, to: nextLine.to }, { from: block.from, insert: nextLine.text + state.lineBreak });
      for (let r of block.ranges)
        ranges.push(EditorSelection.range(Math.min(state.doc.length, r.anchor + size), Math.min(state.doc.length, r.head + size)));
    } else {
      changes.push({ from: nextLine.from, to: block.from }, { from: block.to, insert: state.lineBreak + nextLine.text });
      for (let r of block.ranges)
        ranges.push(EditorSelection.range(r.anchor - size, r.head - size));
    }
  }
  if (!changes.length)
    return false;
  dispatch(state.update({
    changes,
    scrollIntoView: true,
    selection: EditorSelection.create(ranges, state.selection.mainIndex),
    userEvent: "move.line"
  }));
  return true;
}
var moveLineUp = ({ state, dispatch }) => moveLine(state, dispatch, false);
var moveLineDown = ({ state, dispatch }) => moveLine(state, dispatch, true);
function copyLine(state, dispatch, forward) {
  if (state.readOnly)
    return false;
  let changes = [];
  for (let block of selectedLineBlocks(state)) {
    if (forward)
      changes.push({ from: block.from, insert: state.doc.slice(block.from, block.to) + state.lineBreak });
    else
      changes.push({ from: block.to, insert: state.lineBreak + state.doc.slice(block.from, block.to) });
  }
  let changeSet = state.changes(changes);
  dispatch(state.update({
    changes: changeSet,
    selection: state.selection.map(changeSet, forward ? 1 : -1),
    scrollIntoView: true,
    userEvent: "input.copyline"
  }));
  return true;
}
var copyLineUp = ({ state, dispatch }) => copyLine(state, dispatch, false);
var copyLineDown = ({ state, dispatch }) => copyLine(state, dispatch, true);
var deleteLine = (view2) => {
  if (view2.state.readOnly)
    return false;
  let { state } = view2, changes = state.changes(selectedLineBlocks(state).map(({ from, to }) => {
    if (from > 0)
      from--;
    else if (to < state.doc.length)
      to++;
    return { from, to };
  }));
  let selection2 = updateSel(state.selection, (range) => {
    let dist = void 0;
    if (view2.lineWrapping) {
      let block = view2.lineBlockAt(range.head), pos = view2.coordsAtPos(range.head, range.assoc || 1);
      if (pos)
        dist = block.bottom + view2.documentTop - pos.bottom + view2.defaultLineHeight / 2;
    }
    return view2.moveVertically(range, true, dist);
  }).map(changes);
  view2.dispatch({ changes, selection: selection2, scrollIntoView: true, userEvent: "delete.line" });
  return true;
};
function isBetweenBrackets(state, pos) {
  if (/\(\)|\[\]|\{\}/.test(state.sliceDoc(pos - 1, pos + 1)))
    return { from: pos, to: pos };
  let context = syntaxTree(state).resolveInner(pos);
  let before = context.childBefore(pos), after = context.childAfter(pos), closedBy;
  if (before && after && before.to <= pos && after.from >= pos && (closedBy = before.type.prop(NodeProp.closedBy)) && closedBy.indexOf(after.name) > -1 && state.doc.lineAt(before.to).from == state.doc.lineAt(after.from).from && !/\S/.test(state.sliceDoc(before.to, after.from)))
    return { from: before.to, to: after.from };
  return null;
}
var insertNewlineAndIndent = /* @__PURE__ */ newlineAndIndent(false);
var insertBlankLine = /* @__PURE__ */ newlineAndIndent(true);
function newlineAndIndent(atEof) {
  return ({ state, dispatch }) => {
    if (state.readOnly)
      return false;
    let changes = state.changeByRange((range) => {
      let { from, to } = range, line = state.doc.lineAt(from);
      let explode = !atEof && from == to && isBetweenBrackets(state, from);
      if (atEof)
        from = to = (to <= line.to ? line : state.doc.lineAt(to)).to;
      let cx = new IndentContext(state, { simulateBreak: from, simulateDoubleBreak: !!explode });
      let indent2 = getIndentation(cx, from);
      if (indent2 == null)
        indent2 = countColumn(/^\s*/.exec(state.doc.lineAt(from).text)[0], state.tabSize);
      while (to < line.to && /\s/.test(line.text[to - line.from]))
        to++;
      if (explode)
        ({ from, to } = explode);
      else if (from > line.from && from < line.from + 100 && !/\S/.test(line.text.slice(0, from)))
        from = line.from;
      let insert = ["", indentString(state, indent2)];
      if (explode)
        insert.push(indentString(state, cx.lineIndent(line.from, -1)));
      return {
        changes: { from, to, insert: Text.of(insert) },
        range: EditorSelection.cursor(from + 1 + insert[1].length)
      };
    });
    dispatch(state.update(changes, { scrollIntoView: true, userEvent: "input" }));
    return true;
  };
}
function changeBySelectedLine(state, f) {
  let atLine = -1;
  return state.changeByRange((range) => {
    let changes = [];
    for (let pos = range.from; pos <= range.to; ) {
      let line = state.doc.lineAt(pos);
      if (line.number > atLine && (range.empty || range.to > line.from)) {
        f(line, changes, range);
        atLine = line.number;
      }
      pos = line.to + 1;
    }
    let changeSet = state.changes(changes);
    return {
      changes,
      range: EditorSelection.range(changeSet.mapPos(range.anchor, 1), changeSet.mapPos(range.head, 1))
    };
  });
}
var indentSelection = ({ state, dispatch }) => {
  if (state.readOnly)
    return false;
  let updated = /* @__PURE__ */ Object.create(null);
  let context = new IndentContext(state, { overrideIndentation: (start) => {
    let found = updated[start];
    return found == null ? -1 : found;
  } });
  let changes = changeBySelectedLine(state, (line, changes2, range) => {
    let indent2 = getIndentation(context, line.from);
    if (indent2 == null)
      return;
    if (!/\S/.test(line.text))
      indent2 = 0;
    let cur = /^\s*/.exec(line.text)[0];
    let norm = indentString(state, indent2);
    if (cur != norm || range.from < line.from + cur.length) {
      updated[line.from] = indent2;
      changes2.push({ from: line.from, to: line.from + cur.length, insert: norm });
    }
  });
  if (!changes.changes.empty)
    dispatch(state.update(changes, { userEvent: "indent" }));
  return true;
};
var indentMore = ({ state, dispatch }) => {
  if (state.readOnly)
    return false;
  dispatch(state.update(changeBySelectedLine(state, (line, changes) => {
    changes.push({ from: line.from, insert: state.facet(indentUnit) });
  }), { userEvent: "input.indent" }));
  return true;
};
var indentLess = ({ state, dispatch }) => {
  if (state.readOnly)
    return false;
  dispatch(state.update(changeBySelectedLine(state, (line, changes) => {
    let space2 = /^\s*/.exec(line.text)[0];
    if (!space2)
      return;
    let col = countColumn(space2, state.tabSize), keep = 0;
    let insert = indentString(state, Math.max(0, col - getIndentUnit(state)));
    while (keep < space2.length && keep < insert.length && space2.charCodeAt(keep) == insert.charCodeAt(keep))
      keep++;
    changes.push({ from: line.from + keep, to: line.from + space2.length, insert: insert.slice(keep) });
  }), { userEvent: "delete.dedent" }));
  return true;
};
var toggleTabFocusMode = (view2) => {
  view2.setTabFocusMode();
  return true;
};
var insertTab = ({ state, dispatch }) => {
  if (state.selection.ranges.some((r) => !r.empty))
    return indentMore({ state, dispatch });
  dispatch(state.update(state.replaceSelection("	"), { scrollIntoView: true, userEvent: "input" }));
  return true;
};
var emacsStyleKeymap = [
  { key: "Ctrl-b", run: cursorCharLeft, shift: selectCharLeft, preventDefault: true },
  { key: "Ctrl-f", run: cursorCharRight, shift: selectCharRight },
  { key: "Ctrl-p", run: cursorLineUp, shift: selectLineUp },
  { key: "Ctrl-n", run: cursorLineDown, shift: selectLineDown },
  { key: "Ctrl-a", run: cursorLineStart, shift: selectLineStart },
  { key: "Ctrl-e", run: cursorLineEnd, shift: selectLineEnd },
  { key: "Ctrl-d", run: deleteCharForward },
  { key: "Ctrl-h", run: deleteCharBackward },
  { key: "Ctrl-k", run: deleteToLineEnd },
  { key: "Ctrl-Alt-h", run: deleteGroupBackward },
  { key: "Ctrl-o", run: splitLine },
  { key: "Ctrl-t", run: transposeChars },
  { key: "Ctrl-v", run: cursorPageDown }
];
var standardKeymap = /* @__PURE__ */ [
  { key: "ArrowLeft", run: cursorCharLeft, shift: selectCharLeft, preventDefault: true },
  { key: "Mod-ArrowLeft", mac: "Alt-ArrowLeft", run: cursorGroupLeft, shift: selectGroupLeft, preventDefault: true },
  { mac: "Cmd-ArrowLeft", run: cursorLineBoundaryLeft, shift: selectLineBoundaryLeft, preventDefault: true },
  { key: "ArrowRight", run: cursorCharRight, shift: selectCharRight, preventDefault: true },
  { key: "Mod-ArrowRight", mac: "Alt-ArrowRight", run: cursorGroupRight, shift: selectGroupRight, preventDefault: true },
  { mac: "Cmd-ArrowRight", run: cursorLineBoundaryRight, shift: selectLineBoundaryRight, preventDefault: true },
  { key: "ArrowUp", run: cursorLineUp, shift: selectLineUp, preventDefault: true },
  { mac: "Cmd-ArrowUp", run: cursorDocStart, shift: selectDocStart },
  { mac: "Ctrl-ArrowUp", run: cursorPageUp, shift: selectPageUp },
  { key: "ArrowDown", run: cursorLineDown, shift: selectLineDown, preventDefault: true },
  { mac: "Cmd-ArrowDown", run: cursorDocEnd, shift: selectDocEnd },
  { mac: "Ctrl-ArrowDown", run: cursorPageDown, shift: selectPageDown },
  { key: "PageUp", run: cursorPageUp, shift: selectPageUp },
  { key: "PageDown", run: cursorPageDown, shift: selectPageDown },
  { key: "Home", run: cursorLineBoundaryBackward, shift: selectLineBoundaryBackward, preventDefault: true },
  { key: "Mod-Home", run: cursorDocStart, shift: selectDocStart },
  { key: "End", run: cursorLineBoundaryForward, shift: selectLineBoundaryForward, preventDefault: true },
  { key: "Mod-End", run: cursorDocEnd, shift: selectDocEnd },
  { key: "Enter", run: insertNewlineAndIndent, shift: insertNewlineAndIndent },
  { key: "Mod-a", run: selectAll },
  { key: "Backspace", run: deleteCharBackward, shift: deleteCharBackward, preventDefault: true },
  { key: "Delete", run: deleteCharForward, preventDefault: true },
  { key: "Mod-Backspace", mac: "Alt-Backspace", run: deleteGroupBackward, preventDefault: true },
  { key: "Mod-Delete", mac: "Alt-Delete", run: deleteGroupForward, preventDefault: true },
  { mac: "Mod-Backspace", run: deleteLineBoundaryBackward, preventDefault: true },
  { mac: "Mod-Delete", run: deleteLineBoundaryForward, preventDefault: true }
].concat(/* @__PURE__ */ emacsStyleKeymap.map((b) => ({ mac: b.key, run: b.run, shift: b.shift })));
var defaultKeymap = /* @__PURE__ */ [
  { key: "Alt-ArrowLeft", mac: "Ctrl-ArrowLeft", run: cursorSyntaxLeft, shift: selectSyntaxLeft },
  { key: "Alt-ArrowRight", mac: "Ctrl-ArrowRight", run: cursorSyntaxRight, shift: selectSyntaxRight },
  { key: "Alt-ArrowUp", run: moveLineUp },
  { key: "Shift-Alt-ArrowUp", run: copyLineUp },
  { key: "Alt-ArrowDown", run: moveLineDown },
  { key: "Shift-Alt-ArrowDown", run: copyLineDown },
  { key: "Mod-Alt-ArrowUp", run: addCursorAbove },
  { key: "Mod-Alt-ArrowDown", run: addCursorBelow },
  { key: "Escape", run: simplifySelection },
  { key: "Mod-Enter", run: insertBlankLine },
  { key: "Alt-l", mac: "Ctrl-l", run: selectLine },
  { key: "Mod-i", run: selectParentSyntax, preventDefault: true },
  { key: "Mod-[", run: indentLess },
  { key: "Mod-]", run: indentMore },
  { key: "Mod-Alt-\\", run: indentSelection },
  { key: "Shift-Mod-k", run: deleteLine },
  { key: "Shift-Mod-\\", run: cursorMatchingBracket },
  { key: "Mod-/", run: toggleComment },
  { key: "Alt-A", mac: "Ctrl-A", run: toggleBlockComment },
  { key: "Ctrl-m", mac: "Shift-Alt-m", run: toggleTabFocusMode }
].concat(standardKeymap);
var indentWithTab = { key: "Tab", run: indentMore, shift: indentLess };

// node_modules/@codemirror/search/dist/index.js
var basicNormalize = typeof String.prototype.normalize == "function" ? (x) => x.normalize("NFKD") : (x) => x;
var SearchCursor = class {
  /**
  Create a text cursor. The query is the search string, `from` to
  `to` provides the region to search.
  
  When `normalize` is given, it will be called, on both the query
  string and the content it is matched against, before comparing.
  You can, for example, create a case-insensitive search by
  passing `s => s.toLowerCase()`.
  
  Text is always normalized with
  [`.normalize("NFKD")`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/normalize)
  (when supported).
  */
  constructor(text, query, from = 0, to = text.length, normalize, test) {
    this.test = test;
    this.value = { from: 0, to: 0, precise: false };
    this.done = false;
    this.matches = [];
    this.buffer = "";
    this.bufferPos = 0;
    this.iter = text.iterRange(from, to);
    this.bufferStart = from;
    this.normalize = normalize ? (x) => normalize(basicNormalize(x)) : basicNormalize;
    this.query = this.normalize(query);
  }
  peek() {
    if (this.bufferPos == this.buffer.length) {
      this.bufferStart += this.buffer.length;
      this.iter.next();
      if (this.iter.done)
        return -1;
      this.bufferPos = 0;
      this.buffer = this.iter.value;
    }
    return codePointAt(this.buffer, this.bufferPos);
  }
  /**
  Look for the next match. Updates the iterator's
  [`value`](https://codemirror.net/6/docs/ref/#search.SearchCursor.value) and
  [`done`](https://codemirror.net/6/docs/ref/#search.SearchCursor.done) properties. Should be called
  at least once before using the cursor.
  */
  next() {
    while (this.matches.length)
      this.matches.pop();
    return this.nextOverlapping();
  }
  /**
  The `next` method will ignore matches that partially overlap a
  previous match. This method behaves like `next`, but includes
  such matches.
  */
  nextOverlapping() {
    for (; ; ) {
      let next = this.peek();
      if (next < 0) {
        this.done = true;
        return this;
      }
      let str = fromCodePoint(next), start = this.bufferStart + this.bufferPos;
      this.bufferPos += codePointSize(next);
      let norm = this.normalize(str);
      if (norm.length)
        for (let i = 0, pos = start, posPrecise = true; ; i++) {
          let code = norm.charCodeAt(i);
          let match = this.match(code, pos, posPrecise, this.bufferPos + this.bufferStart, i == norm.length - 1);
          if (match) {
            this.value = match;
            return this;
          }
          if (i == norm.length - 1)
            break;
          if (posPrecise && i < str.length && str.charCodeAt(i) == code)
            pos++;
          else
            posPrecise = false;
        }
    }
  }
  match(code, pos, posPrecise, end, endPrecise) {
    let match = null;
    for (let i = 0; i < this.matches.length; ) {
      let partial = this.matches[i], keep = false;
      if (this.query.charCodeAt(partial.index) == code) {
        if (partial.index == this.query.length - 1) {
          match = { from: partial.from, to: end, precise: endPrecise && partial.precise };
        } else {
          partial.index++;
          keep = true;
        }
      }
      if (keep)
        i++;
      else
        this.matches.splice(i, 1);
    }
    if (this.query.charCodeAt(0) == code) {
      if (this.query.length == 1)
        match = { from: pos, to: end, precise: posPrecise && endPrecise };
      else
        this.matches.push({ from: pos, index: 1, precise: posPrecise });
    }
    if (match && this.test && !this.test(match.from, match.to, this.buffer, this.bufferStart))
      match = null;
    return match;
  }
};
if (typeof Symbol != "undefined")
  SearchCursor.prototype[Symbol.iterator] = function() {
    return this;
  };
var empty = { from: -1, to: -1, match: /* @__PURE__ */ /.*/.exec(""), precise: true };
var baseFlags = "gm" + (/x/.unicode == null ? "" : "u");
var RegExpCursor = class {
  /**
  Create a cursor that will search the given range in the given
  document. `query` should be the raw pattern (as you'd pass it to
  `new RegExp`).
  */
  constructor(text, query, options, from = 0, to = text.length) {
    this.text = text;
    this.to = to;
    this.curLine = "";
    this.done = false;
    this.value = empty;
    if (/\\[sWDnr]|\n|\r|\[\^/.test(query))
      return new MultilineRegExpCursor(text, query, options, from, to);
    this.re = new RegExp(query, baseFlags + ((options === null || options === void 0 ? void 0 : options.ignoreCase) ? "i" : ""));
    this.test = options === null || options === void 0 ? void 0 : options.test;
    this.iter = text.iter();
    let startLine = text.lineAt(from);
    this.curLineStart = startLine.from;
    this.matchPos = toCharEnd(text, from);
    this.getLine(this.curLineStart);
  }
  getLine(skip) {
    this.iter.next(skip);
    if (this.iter.lineBreak) {
      this.curLine = "";
    } else {
      this.curLine = this.iter.value;
      if (this.curLineStart + this.curLine.length > this.to)
        this.curLine = this.curLine.slice(0, this.to - this.curLineStart);
      this.iter.next();
    }
  }
  nextLine() {
    this.curLineStart = this.curLineStart + this.curLine.length + 1;
    if (this.curLineStart > this.to)
      this.curLine = "";
    else
      this.getLine(0);
  }
  /**
  Move to the next match, if there is one.
  */
  next() {
    for (let off = this.matchPos - this.curLineStart; ; ) {
      this.re.lastIndex = off;
      let match = this.matchPos <= this.to && this.re.exec(this.curLine);
      if (match) {
        let from = this.curLineStart + match.index, to = from + match[0].length;
        this.matchPos = toCharEnd(this.text, to + (from == to ? 1 : 0));
        if (from == this.curLineStart + this.curLine.length)
          this.nextLine();
        if ((from < to || from > this.value.to) && (!this.test || this.test(from, to, match))) {
          this.value = { from, to, precise: true, match };
          return this;
        }
        off = this.matchPos - this.curLineStart;
      } else if (this.curLineStart + this.curLine.length < this.to) {
        this.nextLine();
        off = 0;
      } else {
        this.done = true;
        return this;
      }
    }
  }
};
var flattened = /* @__PURE__ */ new WeakMap();
var FlattenedDoc = class _FlattenedDoc {
  constructor(from, text) {
    this.from = from;
    this.text = text;
  }
  get to() {
    return this.from + this.text.length;
  }
  static get(doc, from, to) {
    let cached = flattened.get(doc);
    if (!cached || cached.from >= to || cached.to <= from) {
      let flat = new _FlattenedDoc(from, doc.sliceString(from, to));
      flattened.set(doc, flat);
      return flat;
    }
    if (cached.from == from && cached.to == to)
      return cached;
    let { text, from: cachedFrom } = cached;
    if (cachedFrom > from) {
      text = doc.sliceString(from, cachedFrom) + text;
      cachedFrom = from;
    }
    if (cached.to < to)
      text += doc.sliceString(cached.to, to);
    flattened.set(doc, new _FlattenedDoc(cachedFrom, text));
    return new _FlattenedDoc(from, text.slice(from - cachedFrom, to - cachedFrom));
  }
};
var MultilineRegExpCursor = class {
  constructor(text, query, options, from, to) {
    this.text = text;
    this.to = to;
    this.done = false;
    this.value = empty;
    this.matchPos = toCharEnd(text, from);
    this.re = new RegExp(query, baseFlags + ((options === null || options === void 0 ? void 0 : options.ignoreCase) ? "i" : ""));
    this.test = options === null || options === void 0 ? void 0 : options.test;
    this.flat = FlattenedDoc.get(text, from, this.chunkEnd(
      from + 5e3
      /* Chunk.Base */
    ));
  }
  chunkEnd(pos) {
    return pos >= this.to ? this.to : this.text.lineAt(pos).to;
  }
  next() {
    for (; ; ) {
      let off = this.re.lastIndex = this.matchPos - this.flat.from;
      let match = this.re.exec(this.flat.text);
      if (match && !match[0] && match.index == off) {
        this.re.lastIndex = off + 1;
        match = this.re.exec(this.flat.text);
      }
      if (match) {
        let from = this.flat.from + match.index, to = from + match[0].length;
        if ((this.flat.to >= this.to || match.index + match[0].length <= this.flat.text.length - 10) && (!this.test || this.test(from, to, match))) {
          this.value = { from, to, precise: true, match };
          this.matchPos = toCharEnd(this.text, to + (from == to ? 1 : 0));
          return this;
        }
      }
      if (this.flat.to == this.to) {
        this.done = true;
        return this;
      }
      this.flat = FlattenedDoc.get(this.text, this.flat.from, this.chunkEnd(this.flat.from + this.flat.text.length * 2));
    }
  }
};
if (typeof Symbol != "undefined") {
  RegExpCursor.prototype[Symbol.iterator] = MultilineRegExpCursor.prototype[Symbol.iterator] = function() {
    return this;
  };
}
function validRegExp(source) {
  try {
    new RegExp(source, baseFlags);
    return true;
  } catch (_a) {
    return false;
  }
}
function toCharEnd(text, pos) {
  if (pos >= text.length)
    return pos;
  let line = text.lineAt(pos), next;
  while (pos < line.to && (next = line.text.charCodeAt(pos - line.from)) >= 56320 && next < 57344)
    pos++;
  return pos;
}
var gotoLine = (view2) => {
  let open = getDialog(view2, "cm-goto-line");
  if (open) {
    let field = open.dom.querySelector("input[type=text]");
    if (field)
      field.select();
    return true;
  }
  let { state } = view2;
  let line = String(state.doc.lineAt(view2.state.selection.main.head).number);
  let { close, result } = showDialog(view2, {
    class: "cm-goto-line",
    label: state.phrase("Go to line"),
    input: { type: "text", name: "line", value: line },
    focus: true,
    submitLabel: state.phrase("go")
  });
  result.then((form) => {
    let match = form && /^([+-])?(\d+)?(:\d+)?(%)?$/.exec(form.elements["line"].value);
    if (!match) {
      view2.dispatch({ effects: close });
      return;
    }
    let startLine = state.doc.lineAt(state.selection.main.head);
    let [, sign, ln, cl, percent] = match;
    let col = cl ? +cl.slice(1) : 0;
    let line2 = ln ? +ln : startLine.number;
    if (ln && percent) {
      let pc = line2 / 100;
      if (sign)
        pc = pc * (sign == "-" ? -1 : 1) + startLine.number / state.doc.lines;
      line2 = Math.round(state.doc.lines * pc);
    } else if (ln && sign) {
      line2 = line2 * (sign == "-" ? -1 : 1) + startLine.number;
    }
    let docLine = state.doc.line(Math.max(1, Math.min(state.doc.lines, line2)));
    let selection2 = EditorSelection.cursor(docLine.from + Math.max(0, Math.min(col, docLine.length)));
    view2.dispatch({
      effects: [close, EditorView.scrollIntoView(selection2.from, { y: "center" })],
      selection: selection2
    });
  });
  return true;
};
var defaultHighlightOptions = {
  highlightWordAroundCursor: false,
  minSelectionLength: 1,
  maxMatches: 100,
  wholeWords: false
};
var highlightConfig = /* @__PURE__ */ Facet.define({
  combine(options) {
    return combineConfig(options, defaultHighlightOptions, {
      highlightWordAroundCursor: (a, b) => a || b,
      minSelectionLength: Math.min,
      maxMatches: Math.min
    });
  }
});
function highlightSelectionMatches(options) {
  let ext = [defaultTheme, matchHighlighter];
  if (options)
    ext.push(highlightConfig.of(options));
  return ext;
}
var matchDeco = /* @__PURE__ */ Decoration.mark({ class: "cm-selectionMatch" });
var mainMatchDeco = /* @__PURE__ */ Decoration.mark({ class: "cm-selectionMatch cm-selectionMatch-main" });
function insideWordBoundaries(check, state, from, to) {
  return (from == 0 || check(state.sliceDoc(from - 1, from)) != CharCategory.Word) && (to == state.doc.length || check(state.sliceDoc(to, to + 1)) != CharCategory.Word);
}
function insideWord(check, state, from, to) {
  return check(state.sliceDoc(from, from + 1)) == CharCategory.Word && check(state.sliceDoc(to - 1, to)) == CharCategory.Word;
}
var matchHighlighter = /* @__PURE__ */ ViewPlugin.fromClass(class {
  constructor(view2) {
    this.decorations = this.getDeco(view2);
  }
  update(update) {
    if (update.selectionSet || update.docChanged || update.viewportChanged)
      this.decorations = this.getDeco(update.view);
  }
  getDeco(view2) {
    let conf = view2.state.facet(highlightConfig);
    let { state } = view2, sel = state.selection;
    if (sel.ranges.length > 1)
      return Decoration.none;
    let range = sel.main, query, check = null;
    if (range.empty) {
      if (!conf.highlightWordAroundCursor)
        return Decoration.none;
      let word = state.wordAt(range.head);
      if (!word)
        return Decoration.none;
      check = state.charCategorizer(range.head);
      query = state.sliceDoc(word.from, word.to);
    } else {
      let len = range.to - range.from;
      if (len < conf.minSelectionLength || len > 200)
        return Decoration.none;
      if (conf.wholeWords) {
        query = state.sliceDoc(range.from, range.to);
        check = state.charCategorizer(range.head);
        if (!(insideWordBoundaries(check, state, range.from, range.to) && insideWord(check, state, range.from, range.to)))
          return Decoration.none;
      } else {
        query = state.sliceDoc(range.from, range.to);
        if (!query)
          return Decoration.none;
      }
    }
    let deco = [];
    for (let part of view2.visibleRanges) {
      let cursor2 = new SearchCursor(state.doc, query, part.from, part.to);
      while (!cursor2.next().done) {
        let { from, to } = cursor2.value;
        if (!check || insideWordBoundaries(check, state, from, to)) {
          if (range.empty && from <= range.from && to >= range.to)
            deco.push(mainMatchDeco.range(from, to));
          else if (from >= range.to || to <= range.from)
            deco.push(matchDeco.range(from, to));
          if (deco.length > conf.maxMatches)
            return Decoration.none;
        }
      }
    }
    return Decoration.set(deco);
  }
}, {
  decorations: (v) => v.decorations
});
var defaultTheme = /* @__PURE__ */ EditorView.baseTheme({
  ".cm-selectionMatch": { backgroundColor: "#99ff7780" },
  ".cm-searchMatch .cm-selectionMatch": { backgroundColor: "transparent" }
});
var selectWord = ({ state, dispatch }) => {
  let { selection: selection2 } = state;
  let newSel = EditorSelection.create(selection2.ranges.map((range) => state.wordAt(range.head) || EditorSelection.cursor(range.head)), selection2.mainIndex);
  if (newSel.eq(selection2))
    return false;
  dispatch(state.update({ selection: newSel }));
  return true;
};
function findNextOccurrence(state, query) {
  let { main, ranges } = state.selection;
  let word = state.wordAt(main.head), fullWord = word && word.from == main.from && word.to == main.to;
  for (let cycled = false, cursor2 = new SearchCursor(state.doc, query, ranges[ranges.length - 1].to); ; ) {
    cursor2.next();
    if (cursor2.done) {
      if (cycled)
        return null;
      cursor2 = new SearchCursor(state.doc, query, 0, Math.max(0, ranges[ranges.length - 1].from - 1));
      cycled = true;
    } else {
      if (cycled && ranges.some((r) => r.from == cursor2.value.from))
        continue;
      if (fullWord) {
        let word2 = state.wordAt(cursor2.value.from);
        if (!word2 || word2.from != cursor2.value.from || word2.to != cursor2.value.to)
          continue;
      }
      return cursor2.value;
    }
  }
}
var selectNextOccurrence = ({ state, dispatch }) => {
  let { ranges } = state.selection;
  if (ranges.some((sel) => sel.from === sel.to))
    return selectWord({ state, dispatch });
  let searchedText = state.sliceDoc(ranges[0].from, ranges[0].to);
  if (state.selection.ranges.some((r) => state.sliceDoc(r.from, r.to) != searchedText))
    return false;
  let range = findNextOccurrence(state, searchedText);
  if (!range)
    return false;
  dispatch(state.update({
    selection: state.selection.addRange(EditorSelection.range(range.from, range.to), false),
    effects: EditorView.scrollIntoView(range.to)
  }));
  return true;
};
var searchConfigFacet = /* @__PURE__ */ Facet.define({
  combine(configs) {
    return combineConfig(configs, {
      top: false,
      caseSensitive: false,
      literal: false,
      regexp: false,
      wholeWord: false,
      createPanel: (view2) => new SearchPanel(view2),
      scrollToMatch: (range) => EditorView.scrollIntoView(range)
    });
  }
});
var SearchQuery = class {
  /**
  Create a query object.
  */
  constructor(config) {
    this.search = config.search;
    this.caseSensitive = !!config.caseSensitive;
    this.literal = !!config.literal;
    this.regexp = !!config.regexp;
    this.replace = config.replace || "";
    this.valid = !!this.search && (!this.regexp || validRegExp(this.search));
    this.unquoted = this.unquote(this.search);
    this.wholeWord = !!config.wholeWord;
    this.test = config.test;
  }
  /**
  @internal
  */
  unquote(text) {
    return this.literal ? text : text.replace(/\\([nrt\\])/g, (_, ch) => ch == "n" ? "\n" : ch == "r" ? "\r" : ch == "t" ? "	" : "\\");
  }
  /**
  Compare this query to another query.
  */
  eq(other) {
    return this.search == other.search && this.replace == other.replace && this.caseSensitive == other.caseSensitive && this.regexp == other.regexp && this.wholeWord == other.wholeWord && this.test == other.test;
  }
  /**
  @internal
  */
  create() {
    return this.regexp ? new RegExpQuery(this) : new StringQuery(this);
  }
  /**
  Get a search cursor for this query, searching through the given
  range in the given state.
  */
  getCursor(state, from = 0, to) {
    let st = state.doc ? state : EditorState.create({ doc: state });
    if (to == null)
      to = st.doc.length;
    return this.regexp ? regexpCursor(this, st, from, to) : stringCursor(this, st, from, to);
  }
};
var QueryType = class {
  constructor(spec) {
    this.spec = spec;
  }
};
function wrapStringTest(test, state, inner) {
  return (from, to, buffer, bufferPos) => {
    if (inner && !inner(from, to, buffer, bufferPos))
      return false;
    let match = from >= bufferPos && to <= bufferPos + buffer.length ? buffer.slice(from - bufferPos, to - bufferPos) : state.doc.sliceString(from, to);
    return test(match, state, from, to);
  };
}
function stringCursor(spec, state, from, to) {
  let test;
  if (spec.wholeWord)
    test = stringWordTest(state.doc, state.charCategorizer(state.selection.main.head));
  if (spec.test)
    test = wrapStringTest(spec.test, state, test);
  return new SearchCursor(state.doc, spec.unquoted, from, to, spec.caseSensitive ? void 0 : (x) => x.toLowerCase(), test);
}
function stringWordTest(doc, categorizer) {
  return (from, to, buf, bufPos) => {
    if (bufPos > from || bufPos + buf.length < to) {
      bufPos = Math.max(0, from - 2);
      buf = doc.sliceString(bufPos, Math.min(doc.length, to + 2));
    }
    return (categorizer(charBefore(buf, from - bufPos)) != CharCategory.Word || categorizer(charAfter(buf, from - bufPos)) != CharCategory.Word) && (categorizer(charAfter(buf, to - bufPos)) != CharCategory.Word || categorizer(charBefore(buf, to - bufPos)) != CharCategory.Word);
  };
}
var StringQuery = class extends QueryType {
  constructor(spec) {
    super(spec);
  }
  nextMatch(state, curFrom, curTo) {
    let cursor2 = stringCursor(this.spec, state, curTo, state.doc.length).nextOverlapping();
    if (cursor2.done) {
      let end = Math.min(state.doc.length, curFrom + this.spec.unquoted.length);
      cursor2 = stringCursor(this.spec, state, 0, end).nextOverlapping();
    }
    return cursor2.done || cursor2.value.from == curFrom && cursor2.value.to == curTo ? null : cursor2.value;
  }
  // Searching in reverse is, rather than implementing an inverted search
  // cursor, done by scanning chunk after chunk forward.
  prevMatchInRange(state, from, to) {
    for (let pos = to; ; ) {
      let start = Math.max(from, pos - 1e4 - this.spec.unquoted.length);
      let cursor2 = stringCursor(this.spec, state, start, pos), range = null;
      while (!cursor2.nextOverlapping().done)
        range = cursor2.value;
      if (range)
        return range;
      if (start == from)
        return null;
      pos -= 1e4;
    }
  }
  prevMatch(state, curFrom, curTo) {
    let found = this.prevMatchInRange(state, 0, curFrom);
    if (!found)
      found = this.prevMatchInRange(state, Math.max(0, curTo - this.spec.unquoted.length), state.doc.length);
    return found && (found.from != curFrom || found.to != curTo) ? found : null;
  }
  getReplacement(_result) {
    return this.spec.unquote(this.spec.replace);
  }
  matchAll(state, limit) {
    let cursor2 = stringCursor(this.spec, state, 0, state.doc.length), ranges = [];
    while (!cursor2.next().done) {
      if (ranges.length >= limit)
        return null;
      ranges.push(cursor2.value);
    }
    return ranges;
  }
  highlight(state, from, to, add) {
    let cursor2 = stringCursor(this.spec, state, Math.max(0, from - this.spec.unquoted.length), Math.min(to + this.spec.unquoted.length, state.doc.length));
    while (!cursor2.next().done)
      add(cursor2.value.from, cursor2.value.to);
  }
};
function wrapRegexpTest(test, state, inner) {
  return (from, to, match) => {
    return (!inner || inner(from, to, match)) && test(match[0], state, from, to);
  };
}
function regexpCursor(spec, state, from, to) {
  let test;
  if (spec.wholeWord)
    test = regexpWordTest(state.charCategorizer(state.selection.main.head));
  if (spec.test)
    test = wrapRegexpTest(spec.test, state, test);
  return new RegExpCursor(state.doc, spec.search, { ignoreCase: !spec.caseSensitive, test }, from, to);
}
function charBefore(str, index) {
  return str.slice(findClusterBreak(str, index, false), index);
}
function charAfter(str, index) {
  return str.slice(index, findClusterBreak(str, index));
}
function regexpWordTest(categorizer) {
  return (_from, _to, match) => !match[0].length || (categorizer(charBefore(match.input, match.index)) != CharCategory.Word || categorizer(charAfter(match.input, match.index)) != CharCategory.Word) && (categorizer(charAfter(match.input, match.index + match[0].length)) != CharCategory.Word || categorizer(charBefore(match.input, match.index + match[0].length)) != CharCategory.Word);
}
var RegExpQuery = class extends QueryType {
  nextMatch(state, curFrom, curTo) {
    let cursor2 = regexpCursor(this.spec, state, curTo, state.doc.length).next();
    if (cursor2.done)
      cursor2 = regexpCursor(this.spec, state, 0, curFrom).next();
    return cursor2.done ? null : cursor2.value;
  }
  prevMatchInRange(state, from, to) {
    for (let size = 1; ; size++) {
      let start = Math.max(
        from,
        to - size * 1e4
        /* FindPrev.ChunkSize */
      );
      let cursor2 = regexpCursor(this.spec, state, start, to), range = null;
      while (!cursor2.next().done)
        range = cursor2.value;
      if (range && (start == from || range.from > start + 10))
        return range;
      if (start == from)
        return null;
    }
  }
  prevMatch(state, curFrom, curTo) {
    return this.prevMatchInRange(state, 0, curFrom) || this.prevMatchInRange(state, curTo, state.doc.length);
  }
  getReplacement(result) {
    return this.spec.unquote(this.spec.replace).replace(/\$([$&]|\d+)/g, (m, i) => {
      if (i == "&")
        return result.match[0];
      if (i == "$")
        return "$";
      for (let l = i.length; l > 0; l--) {
        let n = +i.slice(0, l);
        if (n > 0 && n < result.match.length)
          return result.match[n] + i.slice(l);
      }
      return m;
    });
  }
  matchAll(state, limit) {
    let cursor2 = regexpCursor(this.spec, state, 0, state.doc.length), ranges = [];
    while (!cursor2.next().done) {
      if (ranges.length >= limit)
        return null;
      ranges.push(cursor2.value);
    }
    return ranges;
  }
  highlight(state, from, to, add) {
    let cursor2 = regexpCursor(this.spec, state, Math.max(
      0,
      from - 250
      /* RegExp.HighlightMargin */
    ), Math.min(to + 250, state.doc.length));
    while (!cursor2.next().done)
      add(cursor2.value.from, cursor2.value.to);
  }
};
var setSearchQuery = /* @__PURE__ */ StateEffect.define();
var togglePanel = /* @__PURE__ */ StateEffect.define();
var searchState = /* @__PURE__ */ StateField.define({
  create(state) {
    return new SearchState(defaultQuery(state).create(), null);
  },
  update(value, tr) {
    for (let effect of tr.effects) {
      if (effect.is(setSearchQuery))
        value = new SearchState(effect.value.create(), value.panel);
      else if (effect.is(togglePanel))
        value = new SearchState(value.query, effect.value ? createSearchPanel : null);
    }
    return value;
  },
  provide: (f) => showPanel.from(f, (val) => val.panel)
});
var SearchState = class {
  constructor(query, panel) {
    this.query = query;
    this.panel = panel;
  }
};
var matchMark = /* @__PURE__ */ Decoration.mark({ class: "cm-searchMatch" });
var selectedMatchMark = /* @__PURE__ */ Decoration.mark({ class: "cm-searchMatch cm-searchMatch-selected" });
var searchHighlighter = /* @__PURE__ */ ViewPlugin.fromClass(class {
  constructor(view2) {
    this.view = view2;
    this.decorations = this.highlight(view2.state.field(searchState));
  }
  update(update) {
    let state = update.state.field(searchState);
    if (state != update.startState.field(searchState) || update.docChanged || update.selectionSet || update.viewportChanged)
      this.decorations = this.highlight(state);
  }
  highlight({ query, panel }) {
    if (!panel || !query.spec.valid)
      return Decoration.none;
    let { view: view2 } = this;
    let builder = new RangeSetBuilder();
    for (let i = 0, ranges = view2.visibleRanges, l = ranges.length; i < l; i++) {
      let { from, to } = ranges[i];
      while (i < l - 1 && to > ranges[i + 1].from - 2 * 250)
        to = ranges[++i].to;
      query.highlight(view2.state, from, to, (from2, to2) => {
        let selected = view2.state.selection.ranges.some((r) => r.from == from2 && r.to == to2);
        builder.add(from2, to2, selected ? selectedMatchMark : matchMark);
      });
    }
    return builder.finish();
  }
}, {
  decorations: (v) => v.decorations
});
function searchCommand(f) {
  return (view2) => {
    let state = view2.state.field(searchState, false);
    return state && state.query.spec.valid ? f(view2, state) : openSearchPanel(view2);
  };
}
var findNext = /* @__PURE__ */ searchCommand((view2, { query }) => {
  let { to } = view2.state.selection.main;
  let next = query.nextMatch(view2.state, to, to);
  if (!next)
    return false;
  let selection2 = EditorSelection.single(next.from, next.to);
  let config = view2.state.facet(searchConfigFacet);
  view2.dispatch({
    selection: selection2,
    effects: [announceMatch(view2, next), config.scrollToMatch(selection2.main, view2)],
    userEvent: "select.search"
  });
  selectSearchInput(view2);
  return true;
});
var findPrevious = /* @__PURE__ */ searchCommand((view2, { query }) => {
  let { state } = view2, { from } = state.selection.main;
  let prev = query.prevMatch(state, from, from);
  if (!prev)
    return false;
  let selection2 = EditorSelection.single(prev.from, prev.to);
  let config = view2.state.facet(searchConfigFacet);
  view2.dispatch({
    selection: selection2,
    effects: [announceMatch(view2, prev), config.scrollToMatch(selection2.main, view2)],
    userEvent: "select.search"
  });
  selectSearchInput(view2);
  return true;
});
var selectMatches = /* @__PURE__ */ searchCommand((view2, { query }) => {
  let ranges = query.matchAll(view2.state, 1e3);
  if (!ranges || !ranges.length)
    return false;
  view2.dispatch({
    selection: EditorSelection.create(ranges.map((r) => EditorSelection.range(r.from, r.to))),
    userEvent: "select.search.matches"
  });
  return true;
});
var selectSelectionMatches = ({ state, dispatch }) => {
  let sel = state.selection;
  if (sel.ranges.length > 1 || sel.main.empty)
    return false;
  let { from, to } = sel.main;
  let ranges = [], main = 0;
  for (let cur = new SearchCursor(state.doc, state.sliceDoc(from, to)); !cur.next().done; ) {
    if (ranges.length > 1e3)
      return false;
    if (cur.value.from == from)
      main = ranges.length;
    ranges.push(EditorSelection.range(cur.value.from, cur.value.to));
  }
  dispatch(state.update({
    selection: EditorSelection.create(ranges, main),
    userEvent: "select.search.matches"
  }));
  return true;
};
var replaceNext = /* @__PURE__ */ searchCommand((view2, { query }) => {
  let { state } = view2, { from, to } = state.selection.main;
  if (state.readOnly)
    return false;
  let match = query.nextMatch(state, from, from);
  if (!match)
    return false;
  let next = match;
  let changes = [], selection2, replacement;
  let effects = [];
  if (!next.precise) {
    next = query.nextMatch(state, next.from, next.to);
  } else if (next.from == from && next.to == to) {
    replacement = state.toText(query.getReplacement(next));
    changes.push({ from: next.from, to: next.to, insert: replacement });
    next = query.nextMatch(state, next.from, next.to);
    effects.push(EditorView.announce.of(state.phrase("replaced match on line $", state.doc.lineAt(from).number) + "."));
  }
  let changeSet = view2.state.changes(changes);
  if (next) {
    selection2 = EditorSelection.single(next.from, next.to).map(changeSet);
    effects.push(announceMatch(view2, next));
    effects.push(state.facet(searchConfigFacet).scrollToMatch(selection2.main, view2));
  }
  view2.dispatch({
    changes: changeSet,
    selection: selection2,
    effects,
    userEvent: "input.replace"
  });
  return true;
});
var replaceAll = /* @__PURE__ */ searchCommand((view2, { query }) => {
  if (view2.state.readOnly)
    return false;
  let changes = [];
  for (let match of query.matchAll(view2.state, 1e9)) {
    let { from, to, precise } = match;
    if (precise)
      changes.push({ from, to, insert: query.getReplacement(match) });
  }
  if (!changes.length)
    return false;
  let announceText = view2.state.phrase("replaced $ matches", changes.length) + ".";
  view2.dispatch({
    changes,
    effects: EditorView.announce.of(announceText),
    userEvent: "input.replace.all"
  });
  return true;
});
function createSearchPanel(view2) {
  return view2.state.facet(searchConfigFacet).createPanel(view2);
}
function defaultQuery(state, fallback) {
  var _a, _b, _c, _d, _e;
  let sel = state.selection.main;
  let selText = sel.empty || sel.to > sel.from + 100 ? "" : state.sliceDoc(sel.from, sel.to);
  if (fallback && !selText)
    return fallback;
  let config = state.facet(searchConfigFacet);
  return new SearchQuery({
    search: ((_a = fallback === null || fallback === void 0 ? void 0 : fallback.literal) !== null && _a !== void 0 ? _a : config.literal) ? selText : selText.replace(/\n/g, "\\n"),
    caseSensitive: (_b = fallback === null || fallback === void 0 ? void 0 : fallback.caseSensitive) !== null && _b !== void 0 ? _b : config.caseSensitive,
    literal: (_c = fallback === null || fallback === void 0 ? void 0 : fallback.literal) !== null && _c !== void 0 ? _c : config.literal,
    regexp: (_d = fallback === null || fallback === void 0 ? void 0 : fallback.regexp) !== null && _d !== void 0 ? _d : config.regexp,
    wholeWord: (_e = fallback === null || fallback === void 0 ? void 0 : fallback.wholeWord) !== null && _e !== void 0 ? _e : config.wholeWord
  });
}
function getSearchInput(view2) {
  let panel = getPanel(view2, createSearchPanel);
  return panel && panel.dom.querySelector("[main-field]");
}
function selectSearchInput(view2) {
  let input = getSearchInput(view2);
  if (input && input == view2.root.activeElement)
    input.select();
}
var openSearchPanel = (view2) => {
  let state = view2.state.field(searchState, false);
  if (state && state.panel) {
    let searchInput = getSearchInput(view2);
    if (searchInput && searchInput != view2.root.activeElement) {
      let query = defaultQuery(view2.state, state.query.spec);
      if (query.valid)
        view2.dispatch({ effects: setSearchQuery.of(query) });
      searchInput.focus();
      searchInput.select();
    }
  } else {
    view2.dispatch({ effects: [
      togglePanel.of(true),
      state ? setSearchQuery.of(defaultQuery(view2.state, state.query.spec)) : StateEffect.appendConfig.of(searchExtensions)
    ] });
  }
  return true;
};
var closeSearchPanel = (view2) => {
  let state = view2.state.field(searchState, false);
  if (!state || !state.panel)
    return false;
  let panel = getPanel(view2, createSearchPanel);
  if (panel && panel.dom.contains(view2.root.activeElement))
    view2.focus();
  view2.dispatch({ effects: togglePanel.of(false) });
  return true;
};
var searchKeymap = [
  { key: "Mod-f", run: openSearchPanel, scope: "editor search-panel" },
  { key: "F3", run: findNext, shift: findPrevious, scope: "editor search-panel", preventDefault: true },
  { key: "Mod-g", run: findNext, shift: findPrevious, scope: "editor search-panel", preventDefault: true },
  { key: "Escape", run: closeSearchPanel, scope: "editor search-panel" },
  { key: "Mod-Shift-l", run: selectSelectionMatches },
  { key: "Mod-Alt-g", run: gotoLine },
  { key: "Mod-d", run: selectNextOccurrence, preventDefault: true }
];
var SearchPanel = class {
  constructor(view2) {
    this.view = view2;
    let query = this.query = view2.state.field(searchState).query.spec;
    this.commit = this.commit.bind(this);
    this.searchField = crelt("input", {
      value: query.search,
      placeholder: phrase(view2, "Find"),
      "aria-label": phrase(view2, "Find"),
      class: "cm-textfield",
      name: "search",
      form: "",
      "main-field": "true",
      onchange: this.commit,
      onkeyup: this.commit
    });
    this.replaceField = crelt("input", {
      value: query.replace,
      placeholder: phrase(view2, "Replace"),
      "aria-label": phrase(view2, "Replace"),
      class: "cm-textfield",
      name: "replace",
      form: "",
      onchange: this.commit,
      onkeyup: this.commit
    });
    this.caseField = crelt("input", {
      type: "checkbox",
      name: "case",
      form: "",
      checked: query.caseSensitive,
      onchange: this.commit
    });
    this.reField = crelt("input", {
      type: "checkbox",
      name: "re",
      form: "",
      checked: query.regexp,
      onchange: this.commit
    });
    this.wordField = crelt("input", {
      type: "checkbox",
      name: "word",
      form: "",
      checked: query.wholeWord,
      onchange: this.commit
    });
    function button(name, onclick, content) {
      return crelt("button", { class: "cm-button", name, onclick, type: "button" }, content);
    }
    this.dom = crelt("div", { onkeydown: (e) => this.keydown(e), class: "cm-search" }, [
      this.searchField,
      button("next", () => findNext(view2), [phrase(view2, "next")]),
      button("prev", () => findPrevious(view2), [phrase(view2, "previous")]),
      button("select", () => selectMatches(view2), [phrase(view2, "all")]),
      crelt("label", null, [this.caseField, phrase(view2, "match case")]),
      crelt("label", null, [this.reField, phrase(view2, "regexp")]),
      crelt("label", null, [this.wordField, phrase(view2, "by word")]),
      ...view2.state.readOnly ? [] : [
        crelt("br"),
        this.replaceField,
        button("replace", () => replaceNext(view2), [phrase(view2, "replace")]),
        button("replaceAll", () => replaceAll(view2), [phrase(view2, "replace all")])
      ],
      crelt("button", {
        name: "close",
        onclick: () => closeSearchPanel(view2),
        "aria-label": phrase(view2, "close"),
        type: "button"
      }, ["\xD7"])
    ]);
  }
  commit() {
    let query = new SearchQuery({
      search: this.searchField.value,
      caseSensitive: this.caseField.checked,
      regexp: this.reField.checked,
      wholeWord: this.wordField.checked,
      replace: this.replaceField.value
    });
    if (!query.eq(this.query)) {
      this.query = query;
      this.view.dispatch({ effects: setSearchQuery.of(query) });
    }
  }
  keydown(e) {
    if (runScopeHandlers(this.view, e, "search-panel")) {
      e.preventDefault();
    } else if (e.keyCode == 13 && e.target == this.searchField) {
      e.preventDefault();
      (e.shiftKey ? findPrevious : findNext)(this.view);
    } else if (e.keyCode == 13 && e.target == this.replaceField) {
      e.preventDefault();
      replaceNext(this.view);
    }
  }
  update(update) {
    for (let tr of update.transactions)
      for (let effect of tr.effects) {
        if (effect.is(setSearchQuery) && !effect.value.eq(this.query))
          this.setQuery(effect.value);
      }
  }
  setQuery(query) {
    this.query = query;
    this.searchField.value = query.search;
    this.replaceField.value = query.replace;
    this.caseField.checked = query.caseSensitive;
    this.reField.checked = query.regexp;
    this.wordField.checked = query.wholeWord;
  }
  mount() {
    this.searchField.select();
  }
  get pos() {
    return 80;
  }
  get top() {
    return this.view.state.facet(searchConfigFacet).top;
  }
};
function phrase(view2, phrase2) {
  return view2.state.phrase(phrase2);
}
var AnnounceMargin = 30;
var Break = /[\s\.,:;?!]/;
function announceMatch(view2, { from, to }) {
  let line = view2.state.doc.lineAt(from), lineEnd = view2.state.doc.lineAt(to).to;
  let start = Math.max(line.from, from - AnnounceMargin), end = Math.min(lineEnd, to + AnnounceMargin);
  let text = view2.state.sliceDoc(start, end);
  if (start != line.from) {
    for (let i = 0; i < AnnounceMargin; i++)
      if (!Break.test(text[i + 1]) && Break.test(text[i])) {
        text = text.slice(i);
        break;
      }
  }
  if (end != lineEnd) {
    for (let i = text.length - 1; i > text.length - AnnounceMargin; i--)
      if (!Break.test(text[i - 1]) && Break.test(text[i])) {
        text = text.slice(0, i);
        break;
      }
  }
  return EditorView.announce.of(`${view2.state.phrase("current match")}. ${text} ${view2.state.phrase("on line")} ${line.number}.`);
}
var baseTheme = /* @__PURE__ */ EditorView.baseTheme({
  ".cm-panel.cm-search": {
    padding: "2px 6px 4px",
    position: "relative",
    "& [name=close]": {
      position: "absolute",
      top: "0",
      right: "4px",
      backgroundColor: "inherit",
      border: "none",
      font: "inherit",
      padding: 0,
      margin: 0
    },
    "& input, & button, & label": {
      margin: ".2em .6em .2em 0"
    },
    "& input[type=checkbox]": {
      marginRight: ".2em"
    },
    "& label": {
      fontSize: "80%",
      whiteSpace: "pre"
    }
  },
  "&light .cm-searchMatch": { backgroundColor: "#ffff0054" },
  "&dark .cm-searchMatch": { backgroundColor: "#00ffff8a" },
  "&light .cm-searchMatch-selected": { backgroundColor: "#ff6a0054" },
  "&dark .cm-searchMatch-selected": { backgroundColor: "#ff00ff8a" }
});
var searchExtensions = [
  searchState,
  /* @__PURE__ */ Prec.low(searchHighlighter),
  baseTheme
];

// node_modules/@codemirror/lint/dist/index.js
var SelectedDiagnostic = class {
  constructor(from, to, diagnostic) {
    this.from = from;
    this.to = to;
    this.diagnostic = diagnostic;
  }
};
var LintState = class _LintState {
  constructor(diagnostics, panel, selected) {
    this.diagnostics = diagnostics;
    this.panel = panel;
    this.selected = selected;
  }
  static init(diagnostics, panel, state) {
    let diagnosticFilter = state.facet(lintConfig).markerFilter;
    if (diagnosticFilter)
      diagnostics = diagnosticFilter(diagnostics, state);
    let sorted = diagnostics.slice().sort((a, b) => a.from - b.from || a.to - b.to);
    let deco = new RangeSetBuilder(), active = [], pos = 0;
    let scan = state.doc.iter(), scanPos = 0, docLen = state.doc.length;
    for (let i = 0; ; ) {
      let next = i == sorted.length ? null : sorted[i];
      if (!next && !active.length)
        break;
      let from, to;
      if (active.length) {
        from = pos;
        to = active.reduce((p, d) => Math.min(p, d.to), next && next.from > from ? next.from : 1e8);
      } else {
        from = next.from;
        if (from > docLen)
          break;
        to = next.to;
        active.push(next);
        i++;
      }
      while (i < sorted.length) {
        let next2 = sorted[i];
        if (next2.from == from && (next2.to > next2.from || next2.to == from)) {
          active.push(next2);
          i++;
          to = Math.min(next2.to, to);
        } else {
          to = Math.min(next2.from, to);
          break;
        }
      }
      to = Math.min(to, docLen);
      let widget = false;
      if (active.some((d) => d.from == from && (d.to == to || to == docLen))) {
        widget = from == to;
        if (!widget && to - from < 10) {
          let behind = from - (scanPos + scan.value.length);
          if (behind > 0) {
            scan.next(behind);
            scanPos = from;
          }
          for (let check = from; ; ) {
            if (check >= to) {
              widget = true;
              break;
            }
            if (!scan.lineBreak && scanPos + scan.value.length > check)
              break;
            check = scanPos + scan.value.length;
            scanPos += scan.value.length;
            scan.next();
          }
        }
      }
      let sev = maxSeverity(active);
      if (widget) {
        deco.add(from, from, Decoration.widget({
          widget: new DiagnosticWidget(sev),
          diagnostics: active.slice()
        }));
      } else {
        let markClass = active.reduce((c, d) => d.markClass ? c + " " + d.markClass : c, "");
        deco.add(from, to, Decoration.mark({
          class: "cm-lintRange cm-lintRange-" + sev + markClass,
          diagnostics: active.slice(),
          inclusiveEnd: active.some((a) => a.to > to)
        }));
      }
      pos = to;
      if (pos == docLen)
        break;
      for (let i2 = 0; i2 < active.length; i2++)
        if (active[i2].to <= pos)
          active.splice(i2--, 1);
    }
    let set = deco.finish();
    return new _LintState(set, panel, findDiagnostic(set));
  }
};
function findDiagnostic(diagnostics, diagnostic = null, after = 0) {
  let found = null;
  diagnostics.between(after, 1e9, (from, to, { spec }) => {
    if (diagnostic && spec.diagnostics.indexOf(diagnostic) < 0)
      return;
    if (!found)
      found = new SelectedDiagnostic(from, to, diagnostic || spec.diagnostics[0]);
    else if (spec.diagnostics.indexOf(found.diagnostic) < 0)
      return false;
    else
      found = new SelectedDiagnostic(found.from, to, found.diagnostic);
  });
  return found;
}
function hideTooltip(tr, tooltip) {
  let from = tooltip.pos, to = tooltip.end || from;
  let result = tr.state.facet(lintConfig).hideOn(tr, from, to);
  if (result != null)
    return result;
  let line = tr.startState.doc.lineAt(tooltip.pos);
  return !!(tr.effects.some((e) => e.is(setDiagnosticsEffect)) || tr.changes.touchesRange(line.from, Math.max(line.to, to)));
}
function maybeEnableLint(state, effects) {
  return state.field(lintState, false) ? effects : effects.concat(StateEffect.appendConfig.of(lintExtensions));
}
function setDiagnostics(state, diagnostics) {
  return {
    effects: maybeEnableLint(state, [setDiagnosticsEffect.of(diagnostics)])
  };
}
var setDiagnosticsEffect = /* @__PURE__ */ StateEffect.define();
var togglePanel2 = /* @__PURE__ */ StateEffect.define();
var movePanelSelection = /* @__PURE__ */ StateEffect.define();
var lintState = /* @__PURE__ */ StateField.define({
  create() {
    return new LintState(Decoration.none, null, null);
  },
  update(value, tr) {
    if (tr.docChanged && value.diagnostics.size) {
      let mapped = value.diagnostics.map(tr.changes), selected = null, panel = value.panel;
      if (value.selected) {
        let selPos = tr.changes.mapPos(value.selected.from, 1);
        selected = findDiagnostic(mapped, value.selected.diagnostic, selPos) || findDiagnostic(mapped, null, selPos);
      }
      if (!mapped.size && panel && tr.state.facet(lintConfig).autoPanel)
        panel = null;
      value = new LintState(mapped, panel, selected);
    }
    for (let effect of tr.effects) {
      if (effect.is(setDiagnosticsEffect)) {
        let panel = !tr.state.facet(lintConfig).autoPanel ? value.panel : effect.value.length ? LintPanel.open : null;
        value = LintState.init(effect.value, panel, tr.state);
      } else if (effect.is(togglePanel2)) {
        value = new LintState(value.diagnostics, effect.value ? LintPanel.open : null, value.selected);
      } else if (effect.is(movePanelSelection)) {
        value = new LintState(value.diagnostics, value.panel, effect.value);
      }
    }
    return value;
  },
  provide: (f) => [
    showPanel.from(f, (val) => val.panel),
    EditorView.decorations.from(f, (s) => s.diagnostics)
  ]
});
var activeMark = /* @__PURE__ */ Decoration.mark({ class: "cm-lintRange cm-lintRange-active" });
function lintTooltip(view2, pos, side) {
  let { diagnostics } = view2.state.field(lintState);
  let found, start = -1, end = -1;
  diagnostics.between(pos - (side < 0 ? 1 : 0), pos + (side > 0 ? 1 : 0), (from, to, { spec }) => {
    if (pos >= from && pos <= to && (from == to || (pos > from || side > 0) && (pos < to || side < 0))) {
      found = spec.diagnostics;
      start = from;
      end = to;
      return false;
    }
  });
  let diagnosticFilter = view2.state.facet(lintConfig).tooltipFilter;
  if (found && diagnosticFilter)
    found = diagnosticFilter(found, view2.state);
  if (!found)
    return null;
  return {
    pos: start,
    end,
    above: true,
    create() {
      return { dom: diagnosticsTooltip(view2, found) };
    }
  };
}
function diagnosticsTooltip(view2, diagnostics) {
  return crelt("ul", { class: "cm-tooltip-lint" }, diagnostics.map((d) => renderDiagnostic(view2, d, false)));
}
var openLintPanel = (view2) => {
  let field = view2.state.field(lintState, false);
  if (!field || !field.panel)
    view2.dispatch({ effects: maybeEnableLint(view2.state, [togglePanel2.of(true)]) });
  let panel = getPanel(view2, LintPanel.open);
  if (panel)
    panel.dom.querySelector(".cm-panel-lint ul").focus();
  return true;
};
var closeLintPanel = (view2) => {
  let field = view2.state.field(lintState, false);
  if (!field || !field.panel)
    return false;
  view2.dispatch({ effects: togglePanel2.of(false) });
  return true;
};
var nextDiagnostic = (view2) => {
  let field = view2.state.field(lintState, false);
  if (!field)
    return false;
  let sel = view2.state.selection.main, next = findDiagnostic(field.diagnostics, null, sel.to + 1);
  if (!next) {
    next = findDiagnostic(field.diagnostics, null, 0);
    if (!next || next.from == sel.from && next.to == sel.to)
      return false;
  }
  view2.dispatch({ selection: { anchor: next.from, head: next.to }, scrollIntoView: true });
  activateHover(view2, next.from, 1, {
    tooltip: lintHover,
    until: (tr) => tr.docChanged || tr.newSelection.main.head < next.from || tr.newSelection.main.head > next.to
  });
  return true;
};
var lintKeymap = [
  { key: "Mod-Shift-m", run: openLintPanel, preventDefault: true },
  { key: "F8", run: nextDiagnostic }
];
var lintConfig = /* @__PURE__ */ Facet.define({
  combine(input) {
    return {
      sources: input.map((i) => i.source).filter((x) => x != null),
      ...combineConfig(input.map((i) => i.config), {
        delay: 750,
        markerFilter: null,
        tooltipFilter: null,
        needsRefresh: null,
        hideOn: () => null
      }, {
        delay: Math.max,
        markerFilter: combineFilter,
        tooltipFilter: combineFilter,
        needsRefresh: (a, b) => !a ? b : !b ? a : (u) => a(u) || b(u),
        hideOn: (a, b) => !a ? b : !b ? a : (t, x, y) => a(t, x, y) || b(t, x, y),
        autoPanel: (a, b) => a || b
      })
    };
  }
});
function combineFilter(a, b) {
  return !a ? b : !b ? a : (d, s) => b(a(d, s), s);
}
function assignKeys(actions) {
  let assigned = [];
  if (actions)
    actions: for (let { name } of actions) {
      for (let i = 0; i < name.length; i++) {
        let ch = name[i];
        if (/[a-zA-Z]/.test(ch) && !assigned.some((c) => c.toLowerCase() == ch.toLowerCase())) {
          assigned.push(ch);
          continue actions;
        }
      }
      assigned.push("");
    }
  return assigned;
}
function renderDiagnostic(view2, diagnostic, inPanel) {
  var _a;
  let keys = inPanel ? assignKeys(diagnostic.actions) : [];
  return crelt("li", { class: "cm-diagnostic cm-diagnostic-" + diagnostic.severity }, crelt("span", { class: "cm-diagnosticText" }, diagnostic.renderMessage ? diagnostic.renderMessage(view2) : diagnostic.message), (_a = diagnostic.actions) === null || _a === void 0 ? void 0 : _a.map((action, i) => {
    let fired = false, click = (e) => {
      e.preventDefault();
      if (fired)
        return;
      fired = true;
      let found = findDiagnostic(view2.state.field(lintState).diagnostics, diagnostic);
      if (found)
        action.apply(view2, found.from, found.to);
    };
    let { name } = action, keyIndex = keys[i] ? name.indexOf(keys[i]) : -1;
    let nameElt = keyIndex < 0 ? name : [
      name.slice(0, keyIndex),
      crelt("u", name.slice(keyIndex, keyIndex + 1)),
      name.slice(keyIndex + 1)
    ];
    let markClass = action.markClass ? " " + action.markClass : "";
    return crelt("button", {
      type: "button",
      class: "cm-diagnosticAction" + markClass,
      onclick: click,
      onmousedown: click,
      "aria-label": ` Action: ${name}${keyIndex < 0 ? "" : ` (access key "${keys[i]})"`}.`
    }, nameElt);
  }), diagnostic.source && crelt("div", { class: "cm-diagnosticSource" }, diagnostic.source));
}
var DiagnosticWidget = class extends WidgetType {
  constructor(sev) {
    super();
    this.sev = sev;
  }
  eq(other) {
    return other.sev == this.sev;
  }
  toDOM() {
    return crelt("span", { class: "cm-lintPoint cm-lintPoint-" + this.sev });
  }
};
var PanelItem = class {
  constructor(view2, diagnostic) {
    this.diagnostic = diagnostic;
    this.id = "item_" + Math.floor(Math.random() * 4294967295).toString(16);
    this.dom = renderDiagnostic(view2, diagnostic, true);
    this.dom.id = this.id;
    this.dom.setAttribute("role", "option");
  }
};
var LintPanel = class _LintPanel {
  constructor(view2) {
    this.view = view2;
    this.items = [];
    let onkeydown = (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey)
        return;
      if (event.keyCode == 27) {
        closeLintPanel(this.view);
        this.view.focus();
      } else if (event.keyCode == 38 || event.keyCode == 33) {
        this.moveSelection((this.selectedIndex - 1 + this.items.length) % this.items.length);
      } else if (event.keyCode == 40 || event.keyCode == 34) {
        this.moveSelection((this.selectedIndex + 1) % this.items.length);
      } else if (event.keyCode == 36) {
        this.moveSelection(0);
      } else if (event.keyCode == 35) {
        this.moveSelection(this.items.length - 1);
      } else if (event.keyCode == 13) {
        this.view.focus();
      } else if (event.keyCode >= 65 && event.keyCode <= 90 && this.selectedIndex >= 0) {
        let { diagnostic } = this.items[this.selectedIndex], keys = assignKeys(diagnostic.actions);
        for (let i = 0; i < keys.length; i++)
          if (keys[i].toUpperCase().charCodeAt(0) == event.keyCode) {
            let found = findDiagnostic(this.view.state.field(lintState).diagnostics, diagnostic);
            if (found)
              diagnostic.actions[i].apply(view2, found.from, found.to);
          }
      } else {
        return;
      }
      event.preventDefault();
    };
    let onclick = (event) => {
      for (let i = 0; i < this.items.length; i++) {
        if (this.items[i].dom.contains(event.target))
          this.moveSelection(i);
      }
    };
    this.list = crelt("ul", {
      tabIndex: 0,
      role: "listbox",
      "aria-label": this.view.state.phrase("Diagnostics"),
      onkeydown,
      onclick
    });
    this.dom = crelt("div", { class: "cm-panel-lint" }, this.list, crelt("button", {
      type: "button",
      name: "close",
      "aria-label": this.view.state.phrase("close"),
      onclick: () => closeLintPanel(this.view)
    }, "\xD7"));
    this.update();
  }
  get selectedIndex() {
    let selected = this.view.state.field(lintState).selected;
    if (!selected)
      return -1;
    for (let i = 0; i < this.items.length; i++)
      if (this.items[i].diagnostic == selected.diagnostic)
        return i;
    return -1;
  }
  update() {
    let { diagnostics, selected } = this.view.state.field(lintState);
    let i = 0, needsSync = false, newSelectedItem = null;
    let seen = /* @__PURE__ */ new Set();
    diagnostics.between(0, this.view.state.doc.length, (_start, _end, { spec }) => {
      for (let diagnostic of spec.diagnostics) {
        if (seen.has(diagnostic))
          continue;
        seen.add(diagnostic);
        let found = -1, item;
        for (let j = i; j < this.items.length; j++)
          if (this.items[j].diagnostic == diagnostic) {
            found = j;
            break;
          }
        if (found < 0) {
          item = new PanelItem(this.view, diagnostic);
          this.items.splice(i, 0, item);
          needsSync = true;
        } else {
          item = this.items[found];
          if (found > i) {
            this.items.splice(i, found - i);
            needsSync = true;
          }
        }
        if (selected && item.diagnostic == selected.diagnostic) {
          if (!item.dom.hasAttribute("aria-selected")) {
            item.dom.setAttribute("aria-selected", "true");
            newSelectedItem = item;
          }
        } else if (item.dom.hasAttribute("aria-selected")) {
          item.dom.removeAttribute("aria-selected");
        }
        i++;
      }
    });
    while (i < this.items.length && !(this.items.length == 1 && this.items[0].diagnostic.from < 0)) {
      needsSync = true;
      this.items.pop();
    }
    if (this.items.length == 0) {
      this.items.push(new PanelItem(this.view, {
        from: -1,
        to: -1,
        severity: "info",
        message: this.view.state.phrase("No diagnostics")
      }));
      needsSync = true;
    }
    if (newSelectedItem) {
      this.list.setAttribute("aria-activedescendant", newSelectedItem.id);
      this.view.requestMeasure({
        key: this,
        read: () => ({ sel: newSelectedItem.dom.getBoundingClientRect(), panel: this.list.getBoundingClientRect() }),
        write: ({ sel, panel }) => {
          let scaleY = panel.height / this.list.offsetHeight;
          if (sel.top < panel.top)
            this.list.scrollTop -= (panel.top - sel.top) / scaleY;
          else if (sel.bottom > panel.bottom)
            this.list.scrollTop += (sel.bottom - panel.bottom) / scaleY;
        }
      });
    } else if (this.selectedIndex < 0) {
      this.list.removeAttribute("aria-activedescendant");
    }
    if (needsSync)
      this.sync();
  }
  sync() {
    let domPos = this.list.firstChild;
    function rm() {
      let prev = domPos;
      domPos = prev.nextSibling;
      prev.remove();
    }
    for (let item of this.items) {
      if (item.dom.parentNode == this.list) {
        while (domPos != item.dom)
          rm();
        domPos = item.dom.nextSibling;
      } else {
        this.list.insertBefore(item.dom, domPos);
      }
    }
    while (domPos)
      rm();
  }
  moveSelection(selectedIndex) {
    if (this.selectedIndex < 0)
      return;
    let field = this.view.state.field(lintState);
    let selection2 = findDiagnostic(field.diagnostics, this.items[selectedIndex].diagnostic);
    if (!selection2)
      return;
    this.view.dispatch({
      selection: { anchor: selection2.from, head: selection2.to },
      scrollIntoView: true,
      effects: movePanelSelection.of(selection2)
    });
  }
  static open(view2) {
    return new _LintPanel(view2);
  }
};
function svg(content, attrs = `viewBox="0 0 40 40"`) {
  return `url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${encodeURIComponent(content)}</svg>')`;
}
function underline(color) {
  return svg(`<path d="m0 2.5 l2 -1.5 l1 0 l2 1.5 l1 0" stroke="${color}" fill="none" stroke-width=".7"/>`, `width="6" height="3"`);
}
var baseTheme2 = /* @__PURE__ */ EditorView.baseTheme({
  ".cm-diagnostic": {
    padding: "3px 6px 3px 8px",
    marginLeft: "-1px",
    display: "block",
    whiteSpace: "pre-wrap"
  },
  ".cm-diagnostic-error": { borderLeft: "5px solid #d11" },
  ".cm-diagnostic-warning": { borderLeft: "5px solid orange" },
  ".cm-diagnostic-info": { borderLeft: "5px solid #999" },
  ".cm-diagnostic-hint": { borderLeft: "5px solid #66d" },
  ".cm-diagnosticAction": {
    font: "inherit",
    border: "none",
    padding: "2px 4px",
    backgroundColor: "#444",
    color: "white",
    borderRadius: "3px",
    marginLeft: "8px",
    cursor: "pointer"
  },
  ".cm-diagnosticSource": {
    fontSize: "70%",
    opacity: 0.7
  },
  ".cm-lintRange": {
    backgroundPosition: "left bottom",
    backgroundRepeat: "repeat-x",
    paddingBottom: "0.7px"
  },
  ".cm-lintRange-error": { backgroundImage: /* @__PURE__ */ underline("#f11") },
  ".cm-lintRange-warning": { backgroundImage: /* @__PURE__ */ underline("orange") },
  ".cm-lintRange-info": { backgroundImage: /* @__PURE__ */ underline("#999") },
  ".cm-lintRange-hint": { backgroundImage: /* @__PURE__ */ underline("#66d") },
  ".cm-lintRange-active": { backgroundColor: "#ffdd9980" },
  ".cm-tooltip-lint": {
    padding: 0,
    margin: 0
  },
  ".cm-lintPoint": {
    position: "relative",
    "&:after": {
      content: '""',
      position: "absolute",
      bottom: 0,
      left: "-2px",
      borderLeft: "3px solid transparent",
      borderRight: "3px solid transparent",
      borderBottom: "4px solid #d11"
    }
  },
  ".cm-lintPoint-warning": {
    "&:after": { borderBottomColor: "orange" }
  },
  ".cm-lintPoint-info": {
    "&:after": { borderBottomColor: "#999" }
  },
  ".cm-lintPoint-hint": {
    "&:after": { borderBottomColor: "#66d" }
  },
  ".cm-panel.cm-panel-lint": {
    position: "relative",
    "& ul": {
      maxHeight: "100px",
      overflowY: "auto",
      "& [aria-selected]": {
        backgroundColor: "#ddd",
        "& u": { textDecoration: "underline" }
      },
      "&:focus [aria-selected]": {
        background_fallback: "#bdf",
        backgroundColor: "Highlight",
        color_fallback: "white",
        color: "HighlightText"
      },
      "& u": { textDecoration: "none" },
      padding: 0,
      margin: 0
    },
    "& [name=close]": {
      position: "absolute",
      top: "0",
      right: "2px",
      background: "inherit",
      border: "none",
      font: "inherit",
      padding: 0,
      margin: 0
    }
  },
  "&dark .cm-lintRange-active": { backgroundColor: "#86714a80" },
  "&dark .cm-panel.cm-panel-lint ul": {
    "& [aria-selected]": {
      backgroundColor: "#2e343e"
    }
  }
});
function severityWeight(sev) {
  return sev == "error" ? 4 : sev == "warning" ? 3 : sev == "info" ? 2 : 1;
}
function maxSeverity(diagnostics) {
  let sev = "hint", weight = 1;
  for (let d of diagnostics) {
    let w = severityWeight(d.severity);
    if (w > weight) {
      weight = w;
      sev = d.severity;
    }
  }
  return sev;
}
var LintGutterMarker = class extends GutterMarker {
  constructor(diagnostics) {
    super();
    this.diagnostics = diagnostics;
    this.severity = maxSeverity(diagnostics);
  }
  toDOM(view2) {
    let elt = document.createElement("div");
    elt.className = "cm-lint-marker cm-lint-marker-" + this.severity;
    let diagnostics = this.diagnostics;
    let diagnosticsFilter = view2.state.facet(lintGutterConfig).tooltipFilter;
    if (diagnosticsFilter)
      diagnostics = diagnosticsFilter(diagnostics, view2.state);
    if (diagnostics.length)
      elt.onmouseover = () => gutterMarkerMouseOver(view2, elt, diagnostics);
    return elt;
  }
};
function trackHoverOn(view2, marker) {
  let mousemove = (event) => {
    let rect = marker.getBoundingClientRect();
    if (event.clientX > rect.left - 10 && event.clientX < rect.right + 10 && event.clientY > rect.top - 10 && event.clientY < rect.bottom + 10)
      return;
    for (let target = event.target; target; target = target.parentNode) {
      if (target.nodeType == 1 && target.classList.contains("cm-tooltip-lint"))
        return;
    }
    window.removeEventListener("mousemove", mousemove);
    if (view2.state.field(lintGutterTooltip))
      view2.dispatch({ effects: setLintGutterTooltip.of(null) });
  };
  window.addEventListener("mousemove", mousemove);
}
function gutterMarkerMouseOver(view2, marker, diagnostics) {
  function hovered() {
    let line = view2.elementAtHeight(marker.getBoundingClientRect().top + 5 - view2.documentTop);
    const linePos = view2.coordsAtPos(line.from);
    if (linePos) {
      view2.dispatch({ effects: setLintGutterTooltip.of({
        pos: line.from,
        above: false,
        clip: false,
        create() {
          return {
            dom: diagnosticsTooltip(view2, diagnostics),
            getCoords: () => marker.getBoundingClientRect()
          };
        }
      }) });
    }
    marker.onmouseout = marker.onmousemove = null;
    trackHoverOn(view2, marker);
  }
  let { hoverTime } = view2.state.facet(lintGutterConfig);
  let hoverTimeout = setTimeout(hovered, hoverTime);
  marker.onmouseout = () => {
    clearTimeout(hoverTimeout);
    marker.onmouseout = marker.onmousemove = null;
  };
  marker.onmousemove = () => {
    clearTimeout(hoverTimeout);
    hoverTimeout = setTimeout(hovered, hoverTime);
  };
}
function markersForDiagnostics(doc, diagnostics) {
  let byLine = /* @__PURE__ */ Object.create(null);
  for (let diagnostic of diagnostics) {
    let line = doc.lineAt(diagnostic.from);
    (byLine[line.from] || (byLine[line.from] = [])).push(diagnostic);
  }
  let markers = [];
  for (let line in byLine) {
    markers.push(new LintGutterMarker(byLine[line]).range(+line));
  }
  return RangeSet.of(markers, true);
}
var lintGutterExtension = /* @__PURE__ */ gutter({
  class: "cm-gutter-lint",
  markers: (view2) => view2.state.field(lintGutterMarkers),
  widgetMarker: (view2, widget, block) => {
    let diagnostics = [];
    view2.state.field(lintGutterMarkers).between(block.from, block.to, (from, to, value) => {
      if (from > block.from && from < block.to)
        diagnostics.push(...value.diagnostics);
    });
    return diagnostics.length ? new LintGutterMarker(diagnostics) : null;
  }
});
var lintGutterMarkers = /* @__PURE__ */ StateField.define({
  create() {
    return RangeSet.empty;
  },
  update(markers, tr) {
    markers = markers.map(tr.changes);
    let diagnosticFilter = tr.state.facet(lintGutterConfig).markerFilter;
    for (let effect of tr.effects) {
      if (effect.is(setDiagnosticsEffect)) {
        let diagnostics = effect.value;
        if (diagnosticFilter)
          diagnostics = diagnosticFilter(diagnostics || [], tr.state);
        markers = markersForDiagnostics(tr.state.doc, diagnostics.slice(0));
      }
    }
    return markers;
  }
});
var setLintGutterTooltip = /* @__PURE__ */ StateEffect.define();
var lintGutterTooltip = /* @__PURE__ */ StateField.define({
  create() {
    return null;
  },
  update(tooltip, tr) {
    if (tooltip && tr.docChanged)
      tooltip = hideTooltip(tr, tooltip) ? null : { ...tooltip, pos: tr.changes.mapPos(tooltip.pos) };
    return tr.effects.reduce((t, e) => e.is(setLintGutterTooltip) ? e.value : t, tooltip);
  },
  provide: (field) => showTooltip.from(field)
});
var lintGutterTheme = /* @__PURE__ */ EditorView.baseTheme({
  ".cm-gutter-lint": {
    width: "1.4em",
    "& .cm-gutterElement": {
      padding: ".2em"
    }
  },
  ".cm-lint-marker": {
    width: "1em",
    height: "1em"
  },
  ".cm-lint-marker-info": {
    content: /* @__PURE__ */ svg(`<path fill="#aaf" stroke="#77e" stroke-width="6" stroke-linejoin="round" d="M5 5L35 5L35 35L5 35Z"/>`)
  },
  ".cm-lint-marker-warning": {
    content: /* @__PURE__ */ svg(`<path fill="#fe8" stroke="#fd7" stroke-width="6" stroke-linejoin="round" d="M20 6L37 35L3 35Z"/>`)
  },
  ".cm-lint-marker-error": {
    content: /* @__PURE__ */ svg(`<circle cx="20" cy="20" r="15" fill="#f87" stroke="#f43" stroke-width="6"/>`)
  }
});
var lintHover = /* @__PURE__ */ hoverTooltip(lintTooltip, { hideOn: hideTooltip });
var lintExtensions = [
  lintState,
  /* @__PURE__ */ EditorView.decorations.compute([lintState], (state) => {
    let { selected, panel } = state.field(lintState);
    return !selected || !panel || selected.from == selected.to ? Decoration.none : Decoration.set([
      activeMark.range(selected.from, selected.to)
    ]);
  }),
  lintHover,
  baseTheme2
];
var lintGutterConfig = /* @__PURE__ */ Facet.define({
  combine(configs) {
    return combineConfig(configs, {
      hoverTime: 300,
      markerFilter: null,
      tooltipFilter: null
    });
  }
});
function lintGutter(config = {}) {
  return [lintGutterConfig.of(config), lintGutterMarkers, lintGutterExtension, lintGutterTheme, lintGutterTooltip];
}

// node_modules/codemirror/dist/index.js
var basicSetup = /* @__PURE__ */ (() => [
  lineNumbers(),
  highlightActiveLineGutter(),
  highlightSpecialChars(),
  history(),
  foldGutter(),
  drawSelection(),
  dropCursor(),
  EditorState.allowMultipleSelections.of(true),
  indentOnInput(),
  syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
  bracketMatching(),
  closeBrackets(),
  autocompletion(),
  rectangularSelection(),
  crosshairCursor(),
  highlightActiveLine(),
  highlightSelectionMatches(),
  keymap.of([
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...searchKeymap,
    ...historyKeymap,
    ...foldKeymap,
    ...completionKeymap,
    ...lintKeymap
  ])
])();

// node_modules/@lezer/python/dist/index.js
var printKeyword = 1;
var indent = 194;
var dedent = 195;
var newline$1 = 196;
var blankLineStart = 197;
var newlineBracketed = 198;
var eof = 199;
var stringContent = 200;
var Escape = 2;
var replacementStart = 3;
var stringEnd = 201;
var ParenL = 24;
var ParenthesizedExpression = 25;
var TupleExpression = 49;
var ComprehensionExpression = 50;
var BracketL = 55;
var ArrayExpression = 56;
var ArrayComprehensionExpression = 57;
var BraceL = 59;
var DictionaryExpression = 60;
var DictionaryComprehensionExpression = 61;
var SetExpression = 62;
var SetComprehensionExpression = 63;
var ArgList = 65;
var subscript = 238;
var String$1 = 71;
var stringStart = 241;
var stringStartD = 242;
var stringStartL = 243;
var stringStartLD = 244;
var stringStartR = 245;
var stringStartRD = 246;
var stringStartRL = 247;
var stringStartRLD = 248;
var FormatString = 72;
var stringStartF = 249;
var stringStartFD = 250;
var stringStartFL = 251;
var stringStartFLD = 252;
var stringStartFR = 253;
var stringStartFRD = 254;
var stringStartFRL = 255;
var stringStartFRLD = 256;
var FormatReplacement = 73;
var nestedFormatReplacement = 77;
var importList = 263;
var TypeParamList = 112;
var ParamList = 130;
var SequencePattern = 151;
var MappingPattern = 152;
var PatternArgList = 155;
var newline = 10;
var carriageReturn = 13;
var space = 32;
var tab = 9;
var hash = 35;
var parenOpen = 40;
var dot = 46;
var braceOpen = 123;
var braceClose = 125;
var singleQuote = 39;
var doubleQuote = 34;
var backslash = 92;
var letter_o = 111;
var letter_x = 120;
var letter_N = 78;
var letter_u = 117;
var letter_U = 85;
var bracketed = /* @__PURE__ */ new Set([
  ParenthesizedExpression,
  TupleExpression,
  ComprehensionExpression,
  importList,
  ArgList,
  ParamList,
  ArrayExpression,
  ArrayComprehensionExpression,
  subscript,
  SetExpression,
  SetComprehensionExpression,
  FormatString,
  FormatReplacement,
  nestedFormatReplacement,
  DictionaryExpression,
  DictionaryComprehensionExpression,
  SequencePattern,
  MappingPattern,
  PatternArgList,
  TypeParamList
]);
function isLineBreak(ch) {
  return ch == newline || ch == carriageReturn;
}
function isHex(ch) {
  return ch >= 48 && ch <= 57 || ch >= 65 && ch <= 70 || ch >= 97 && ch <= 102;
}
var newlines = new ExternalTokenizer((input, stack) => {
  let prev;
  if (input.next < 0) {
    input.acceptToken(eof);
  } else if (stack.context.flags & cx_Bracketed) {
    if (isLineBreak(input.next)) input.acceptToken(newlineBracketed, 1);
  } else if (((prev = input.peek(-1)) < 0 || isLineBreak(prev)) && stack.canShift(blankLineStart)) {
    let spaces = 0;
    while (input.next == space || input.next == tab) {
      input.advance();
      spaces++;
    }
    if (input.next == newline || input.next == carriageReturn || input.next == hash)
      input.acceptToken(blankLineStart, -spaces);
  } else if (isLineBreak(input.next)) {
    input.acceptToken(newline$1, 1);
  }
}, { contextual: true });
var indentation = new ExternalTokenizer((input, stack) => {
  let context = stack.context;
  if (context.flags) return;
  let prev = input.peek(-1);
  if (prev == newline || prev == carriageReturn) {
    let depth = 0, chars = 0;
    for (; ; ) {
      if (input.next == space) depth++;
      else if (input.next == tab) depth += 8 - depth % 8;
      else break;
      input.advance();
      chars++;
    }
    if (depth != context.indent && input.next != newline && input.next != carriageReturn && input.next != hash) {
      if (depth < context.indent) input.acceptToken(dedent, -chars);
      else input.acceptToken(indent);
    }
  }
});
var cx_Bracketed = 1;
var cx_String = 2;
var cx_DoubleQuote = 4;
var cx_Long = 8;
var cx_Raw = 16;
var cx_Format = 32;
function Context(parent, indent2, flags) {
  this.parent = parent;
  this.indent = indent2;
  this.flags = flags;
  this.hash = (parent ? parent.hash + parent.hash << 8 : 0) + indent2 + (indent2 << 4) + flags + (flags << 6);
}
var topIndent = new Context(null, 0, 0);
function countIndent(space2) {
  let depth = 0;
  for (let i = 0; i < space2.length; i++)
    depth += space2.charCodeAt(i) == tab ? 8 - depth % 8 : 1;
  return depth;
}
var stringFlags = new Map([
  [stringStart, 0],
  [stringStartD, cx_DoubleQuote],
  [stringStartL, cx_Long],
  [stringStartLD, cx_Long | cx_DoubleQuote],
  [stringStartR, cx_Raw],
  [stringStartRD, cx_Raw | cx_DoubleQuote],
  [stringStartRL, cx_Raw | cx_Long],
  [stringStartRLD, cx_Raw | cx_Long | cx_DoubleQuote],
  [stringStartF, cx_Format],
  [stringStartFD, cx_Format | cx_DoubleQuote],
  [stringStartFL, cx_Format | cx_Long],
  [stringStartFLD, cx_Format | cx_Long | cx_DoubleQuote],
  [stringStartFR, cx_Format | cx_Raw],
  [stringStartFRD, cx_Format | cx_Raw | cx_DoubleQuote],
  [stringStartFRL, cx_Format | cx_Raw | cx_Long],
  [stringStartFRLD, cx_Format | cx_Raw | cx_Long | cx_DoubleQuote]
].map(([term, flags]) => [term, flags | cx_String]));
var trackIndent = new ContextTracker({
  start: topIndent,
  reduce(context, term, _, input) {
    if (context.flags & cx_Bracketed && bracketed.has(term) || (term == String$1 || term == FormatString) && context.flags & cx_String)
      return context.parent;
    return context;
  },
  shift(context, term, stack, input) {
    if (term == indent)
      return new Context(context, countIndent(input.read(input.pos, stack.pos)), 0);
    if (term == dedent)
      return context.parent;
    if (term == ParenL || term == BracketL || term == BraceL || term == replacementStart)
      return new Context(context, 0, cx_Bracketed);
    if (stringFlags.has(term))
      return new Context(context, 0, stringFlags.get(term) | context.flags & cx_Bracketed);
    return context;
  },
  hash(context) {
    return context.hash;
  }
});
var legacyPrint = new ExternalTokenizer((input) => {
  for (let i = 0; i < 5; i++) {
    if (input.next != "print".charCodeAt(i)) return;
    input.advance();
  }
  if (/\w/.test(String.fromCharCode(input.next))) return;
  for (let off = 0; ; off++) {
    let next = input.peek(off);
    if (next == space || next == tab) continue;
    if (next != parenOpen && next != dot && next != newline && next != carriageReturn && next != hash)
      input.acceptToken(printKeyword);
    return;
  }
});
var strings = new ExternalTokenizer((input, stack) => {
  let { flags } = stack.context;
  let quote = flags & cx_DoubleQuote ? doubleQuote : singleQuote;
  let long = (flags & cx_Long) > 0;
  let escapes = !(flags & cx_Raw);
  let format = (flags & cx_Format) > 0;
  let start = input.pos;
  for (; ; ) {
    if (input.next < 0) {
      break;
    } else if (format && input.next == braceOpen) {
      if (input.peek(1) == braceOpen) {
        input.advance(2);
      } else {
        if (input.pos == start) {
          input.acceptToken(replacementStart, 1);
          return;
        }
        break;
      }
    } else if (escapes && input.next == backslash) {
      if (input.pos == start) {
        input.advance();
        let escaped = input.next;
        if (escaped >= 0) {
          input.advance();
          skipEscape(input, escaped);
        }
        input.acceptToken(Escape);
        return;
      }
      break;
    } else if (input.next == backslash && !escapes && input.peek(1) > -1) {
      input.advance(2);
    } else if (input.next == quote && (!long || input.peek(1) == quote && input.peek(2) == quote)) {
      if (input.pos == start) {
        input.acceptToken(stringEnd, long ? 3 : 1);
        return;
      }
      break;
    } else if (input.next == newline) {
      if (long) {
        input.advance();
      } else if (input.pos == start) {
        input.acceptToken(stringEnd);
        return;
      }
      break;
    } else {
      input.advance();
    }
  }
  if (input.pos > start) input.acceptToken(stringContent);
});
function skipEscape(input, ch) {
  if (ch == letter_o) {
    for (let i = 0; i < 2 && input.next >= 48 && input.next <= 55; i++) input.advance();
  } else if (ch == letter_x) {
    for (let i = 0; i < 2 && isHex(input.next); i++) input.advance();
  } else if (ch == letter_u) {
    for (let i = 0; i < 4 && isHex(input.next); i++) input.advance();
  } else if (ch == letter_U) {
    for (let i = 0; i < 8 && isHex(input.next); i++) input.advance();
  } else if (ch == letter_N) {
    if (input.next == braceOpen) {
      input.advance();
      while (input.next >= 0 && input.next != braceClose && input.next != singleQuote && input.next != doubleQuote && input.next != newline) input.advance();
      if (input.next == braceClose) input.advance();
    }
  }
}
var pythonHighlighting = styleTags({
  'async "*" "**" FormatConversion FormatSpec': tags.modifier,
  "for while if elif else try except finally return raise break continue with pass assert await yield match case": tags.controlKeyword,
  "in not and or is del": tags.operatorKeyword,
  "from def class global nonlocal lambda": tags.definitionKeyword,
  import: tags.moduleKeyword,
  "with as print": tags.keyword,
  Boolean: tags.bool,
  None: tags.null,
  VariableName: tags.variableName,
  "CallExpression/VariableName": tags.function(tags.variableName),
  "FunctionDefinition/VariableName": tags.function(tags.definition(tags.variableName)),
  "ClassDefinition/VariableName": tags.definition(tags.className),
  PropertyName: tags.propertyName,
  "CallExpression/MemberExpression/PropertyName": tags.function(tags.propertyName),
  Comment: tags.lineComment,
  Number: tags.number,
  String: tags.string,
  FormatString: tags.special(tags.string),
  Escape: tags.escape,
  UpdateOp: tags.updateOperator,
  "ArithOp!": tags.arithmeticOperator,
  BitOp: tags.bitwiseOperator,
  CompareOp: tags.compareOperator,
  AssignOp: tags.definitionOperator,
  Ellipsis: tags.punctuation,
  At: tags.meta,
  "( )": tags.paren,
  "[ ]": tags.squareBracket,
  "{ }": tags.brace,
  ".": tags.derefOperator,
  ", ;": tags.separator
});
var spec_identifier = { __proto__: null, await: 44, or: 54, and: 56, in: 60, not: 62, is: 64, if: 70, else: 72, lambda: 76, yield: 94, from: 96, async: 102, for: 104, None: 162, True: 164, False: 164, del: 178, pass: 182, break: 186, continue: 190, return: 194, raise: 202, import: 206, as: 208, global: 212, nonlocal: 214, assert: 218, type: 223, elif: 236, while: 240, try: 246, except: 248, finally: 250, with: 254, def: 258, class: 268, match: 279, case: 285 };
var parser = LRParser.deserialize({
  version: 14,
  states: "##jQ`QeOOP$}OSOOO&WQtO'#HUOOQS'#Co'#CoOOQS'#Cp'#CpO'vQdO'#CnO*UQtO'#HTOOQS'#HU'#HUOOQS'#DU'#DUOOQS'#HT'#HTO*rQdO'#D_O+VQdO'#DfO+gQdO'#DjO+zOWO'#DuO,VOWO'#DvO.[QtO'#GuOOQS'#Gu'#GuO'vQdO'#GtO0ZQtO'#GtOOQS'#Eb'#EbO0rQdO'#EcOOQS'#Gs'#GsO0|QdO'#GrOOQV'#Gr'#GrO1XQdO'#FYOOQS'#G^'#G^O1^QdO'#FXOOQV'#IS'#ISOOQV'#Gq'#GqOOQV'#Fq'#FqQ`QeOOO'vQdO'#CqO1lQdO'#C}O1sQdO'#DRO2RQdO'#HYO2cQtO'#EVO'vQdO'#EWOOQS'#EY'#EYOOQS'#E['#E[OOQS'#E^'#E^O2wQdO'#E`O3_QdO'#EdO3rQdO'#EfO3zQtO'#EfO1XQdO'#EiO0rQdO'#ElO1XQdO'#EnO0rQdO'#EtO0rQdO'#EwO4VQdO'#EyO4^QdO'#FOO4iQdO'#EzO0rQdO'#FOO1XQdO'#FQO1XQdO'#FVO4nQdO'#F[P4uOdO'#GpPOOO)CBd)CBdOOQS'#Ce'#CeOOQS'#Cf'#CfOOQS'#Cg'#CgOOQS'#Ch'#ChOOQS'#Ci'#CiOOQS'#Cj'#CjOOQS'#Cl'#ClO'vQdO,59OO'vQdO,59OO'vQdO,59OO'vQdO,59OO'vQdO,59OO'vQdO,59OO5TQdO'#DoOOQS,5:Y,5:YO5hQdO'#HdOOQS,5:],5:]O5uQ!fO,5:]O5zQtO,59YO1lQdO,59bO1lQdO,59bO1lQdO,59bO8jQdO,59bO8oQdO,59bO8vQdO,59jO8}QdO'#HTO:TQdO'#HSOOQS'#HS'#HSOOQS'#D['#D[O:lQdO,59aO'vQdO,59aO:zQdO,59aOOQS,59y,59yO;PQdO,5:RO'vQdO,5:ROOQS,5:Q,5:QO;_QdO,5:QO;dQdO,5:XO'vQdO,5:XO'vQdO,5:VOOQS,5:U,5:UO;uQdO,5:UO;zQdO,5:WOOOW'#Fy'#FyO<POWO,5:aOOQS,5:a,5:aO<[QdO'#HwOOOW'#Dw'#DwOOOW'#Fz'#FzO<lOWO,5:bOOQS,5:b,5:bOOQS'#F}'#F}O<zQtO,5:iO?lQtO,5=`O@VQ#xO,5=`O@vQtO,5=`OOQS,5:},5:}OA_QeO'#GWOBqQdO,5;^OOQV,5=^,5=^OB|QtO'#IPOCkQdO,5;tOOQS-E:[-E:[OOQV,5;s,5;sO4dQdO'#FQOOQV-E9o-E9oOCsQtO,59]OEzQtO,59iOFeQdO'#HVOFpQdO'#HVO1XQdO'#HVOF{QdO'#DTOGTQdO,59mOGYQdO'#HZO'vQdO'#HZO0rQdO,5=tOOQS,5=t,5=tO0rQdO'#EROOQS'#ES'#ESOGwQdO'#GPOHXQdO,58|OHXQdO,58|O*xQdO,5:oOHgQtO'#H]OOQS,5:r,5:rOOQS,5:z,5:zOHzQdO,5;OOI]QdO'#IOO1XQdO'#H}OOQS,5;Q,5;QOOQS'#GT'#GTOIqQtO,5;QOJPQdO,5;QOJUQdO'#IQOOQS,5;T,5;TOJdQdO'#H|OOQS,5;W,5;WOJuQdO,5;YO4iQdO,5;`O4iQdO,5;cOJ}QtO'#ITO'vQdO'#ITOKXQdO,5;eO4VQdO,5;eO0rQdO,5;jO1XQdO,5;lOK^QeO'#EuOLjQgO,5;fO!!kQdO'#IUO4iQdO,5;jO!!vQdO,5;lO!#OQdO,5;qO!#ZQtO,5;vO'vQdO,5;vPOOO,5=[,5=[P!#bOSO,5=[P!#jOdO,5=[O!&bQtO1G.jO!&iQtO1G.jO!)YQtO1G.jO!)dQtO1G.jO!+}QtO1G.jO!,bQtO1G.jO!,uQdO'#HcO!-TQtO'#GuO0rQdO'#HcO!-_QdO'#HbOOQS,5:Z,5:ZO!-gQdO,5:ZO!-lQdO'#HeO!-wQdO'#HeO!.[QdO,5>OOOQS'#Ds'#DsOOQS1G/w1G/wOOQS1G.|1G.|O!/[QtO1G.|O!/cQtO1G.|O1lQdO1G.|O!0OQdO1G/UOOQS'#DZ'#DZO0rQdO,59tOOQS1G.{1G.{O!0VQdO1G/eO!0gQdO1G/eO!0oQdO1G/fO'vQdO'#H[O!0tQdO'#H[O!0yQtO1G.{O!1ZQdO,59iO!2aQdO,5=zO!2qQdO,5=zO!2yQdO1G/mO!3OQtO1G/mOOQS1G/l1G/lO!3`QdO,5=uO!4VQdO,5=uO0rQdO1G/qO!4tQdO1G/sO!4yQtO1G/sO!5ZQtO1G/qOOQS1G/p1G/pOOQS1G/r1G/rOOOW-E9w-E9wOOQS1G/{1G/{O!5kQdO'#HxO0rQdO'#HxO!5|QdO,5>cOOOW-E9x-E9xOOQS1G/|1G/|OOQS-E9{-E9{O!6[Q#xO1G2zO!6{QtO1G2zO'vQdO,5<jOOQS,5<j,5<jOOQS-E9|-E9|OOQS,5<r,5<rOOQS-E:U-E:UOOQV1G0x1G0xO1XQdO'#GRO!7dQtO,5>kOOQS1G1`1G1`O!8RQdO1G1`OOQS'#DV'#DVO0rQdO,5=qOOQS,5=q,5=qO!8WQdO'#FrO!8cQdO,59oO!8kQdO1G/XO!8uQtO,5=uOOQS1G3`1G3`OOQS,5:m,5:mO!9fQdO'#GtOOQS,5<k,5<kOOQS-E9}-E9}O!9wQdO1G.hOOQS1G0Z1G0ZO!:VQdO,5=wO!:gQdO,5=wO0rQdO1G0jO0rQdO1G0jO!:xQdO,5>jO!;ZQdO,5>jO1XQdO,5>jO!;lQdO,5>iOOQS-E:R-E:RO!;qQdO1G0lO!;|QdO1G0lO!<RQdO,5>lO!<aQdO,5>lO!<oQdO,5>hO!=VQdO,5>hO!=hQdO'#EpO0rQdO1G0tO!=sQdO1G0tO!=xQgO1G0zO!AvQgO1G0}O!EqQdO,5>oO!E{QdO,5>oO!FTQtO,5>oO0rQdO1G1PO!F_QdO1G1PO4iQdO1G1UO!!vQdO1G1WOOQV,5;a,5;aO!FdQfO,5;aO!FiQgO1G1QO!JjQdO'#GZO4iQdO1G1QO4iQdO1G1QO!JzQdO,5>pO!KXQdO,5>pO1XQdO,5>pOOQV1G1U1G1UO!KaQdO'#FSO!KrQ!fO1G1WO!KzQdO1G1WOOQV1G1]1G1]O4iQdO1G1]O!LPQdO1G1]O!LXQdO'#F^OOQV1G1b1G1bO!#ZQtO1G1bPOOO1G2v1G2vP!L^OSO1G2vOOQS,5=},5=}OOQS'#Dp'#DpO0rQdO,5=}O!LfQdO,5=|O!LyQdO,5=|OOQS1G/u1G/uO!MRQdO,5>PO!McQdO,5>PO!MkQdO,5>PO!NOQdO,5>PO!N`QdO,5>POOQS1G3j1G3jOOQS7+$h7+$hO!8kQdO7+$pO#!RQdO1G.|O#!YQdO1G.|OOQS1G/`1G/`OOQS,5<`,5<`O'vQdO,5<`OOQS7+%P7+%PO#!aQdO7+%POOQS-E9r-E9rOOQS7+%Q7+%QO#!qQdO,5=vO'vQdO,5=vOOQS7+$g7+$gO#!vQdO7+%PO##OQdO7+%QO##TQdO1G3fOOQS7+%X7+%XO##eQdO1G3fO##mQdO7+%XOOQS,5<_,5<_O'vQdO,5<_O##rQdO1G3aOOQS-E9q-E9qO#$iQdO7+%]OOQS7+%_7+%_O#$wQdO1G3aO#%fQdO7+%_O#%kQdO1G3gO#%{QdO1G3gO#&TQdO7+%]O#&YQdO,5>dO#&sQdO,5>dO#&sQdO,5>dOOQS'#Dx'#DxO#'UO&jO'#DzO#'aO`O'#HyOOOW1G3}1G3}O#'fQdO1G3}O#'nQdO1G3}O#'yQ#xO7+(fO#(jQtO1G2UP#)TQdO'#GOOOQS,5<m,5<mOOQS-E:P-E:POOQS7+&z7+&zOOQS1G3]1G3]OOQS,5<^,5<^OOQS-E9p-E9pOOQS7+$s7+$sO#)bQdO,5=`O#){QdO,5=`O#*^QtO,5<aO#*qQdO1G3cOOQS-E9s-E9sOOQS7+&U7+&UO#+RQdO7+&UO#+aQdO,5<nO#+uQdO1G4UOOQS-E:Q-E:QO#,WQdO1G4UOOQS1G4T1G4TOOQS7+&W7+&WO#,iQdO7+&WOOQS,5<p,5<pO#,tQdO1G4WOOQS-E:S-E:SOOQS,5<l,5<lO#-SQdO1G4SOOQS-E:O-E:OO1XQdO'#EqO#-jQdO'#EqO#-uQdO'#IRO#-}QdO,5;[OOQS7+&`7+&`O0rQdO7+&`O#.SQgO7+&fO!JmQdO'#GXO4iQdO7+&fO4iQdO7+&iO#2QQtO,5<tO'vQdO,5<tO#2[QdO1G4ZOOQS-E:W-E:WO#2fQdO1G4ZO4iQdO7+&kO0rQdO7+&kOOQV7+&p7+&pO!KrQ!fO7+&rO!KzQdO7+&rO`QeO1G0{OOQV-E:X-E:XO4iQdO7+&lO4iQdO7+&lOOQV,5<u,5<uO#2nQdO,5<uO!JmQdO,5<uOOQV7+&l7+&lO#2yQgO7+&lO#6tQdO,5<vO#7PQdO1G4[OOQS-E:Y-E:YO#7^QdO1G4[O#7fQdO'#IWO#7tQdO'#IWO1XQdO'#IWOOQS'#IW'#IWO#8PQdO'#IVOOQS,5;n,5;nO#8XQdO,5;nO0rQdO'#FUOOQV7+&r7+&rO4iQdO7+&rOOQV7+&w7+&wO4iQdO7+&wO#8^QfO,5;xOOQV7+&|7+&|POOO7+(b7+(bO#8cQdO1G3iOOQS,5<c,5<cO#8qQdO1G3hOOQS-E9u-E9uO#9UQdO,5<dO#9aQdO,5<dO#9tQdO1G3kOOQS-E9v-E9vO#:UQdO1G3kO#:^QdO1G3kO#:nQdO1G3kO#:UQdO1G3kOOQS<<H[<<H[O#:yQtO1G1zOOQS<<Hk<<HkP#;WQdO'#FtO8vQdO1G3bO#;eQdO1G3bO#;jQdO<<HkOOQS<<Hl<<HlO#;zQdO7+)QOOQS<<Hs<<HsO#<[QtO1G1yP#<{QdO'#FsO#=YQdO7+)RO#=jQdO7+)RO#=rQdO<<HwO#=wQdO7+({OOQS<<Hy<<HyO#>nQdO,5<bO'vQdO,5<bOOQS-E9t-E9tOOQS<<Hw<<HwOOQS,5<g,5<gO0rQdO,5<gO#>sQdO1G4OOOQS-E9y-E9yO#?^QdO1G4OO<[QdO'#H{OOOO'#D{'#D{OOOO'#F|'#F|O#?oO&jO,5:fOOOW,5>e,5>eOOOW7+)i7+)iO#?zQdO7+)iO#@SQdO1G2zO#@mQdO1G2zP'vQdO'#FuO0rQdO<<IpO1XQdO1G2YP1XQdO'#GSO#AOQdO7+)pO#AaQdO7+)pOOQS<<Ir<<IrP1XQdO'#GUP0rQdO'#GQOOQS,5;],5;]O#ArQdO,5>mO#BQQdO,5>mOOQS1G0v1G0vOOQS<<Iz<<IzOOQV-E:V-E:VO4iQdO<<JQOOQV,5<s,5<sO4iQdO,5<sOOQV<<JQ<<JQOOQV<<JT<<JTO#BYQtO1G2`P#BdQdO'#GYO#BkQdO7+)uO#BuQgO<<JVO4iQdO<<JVOOQV<<J^<<J^O4iQdO<<J^O!KrQ!fO<<J^O#FpQgO7+&gOOQV<<JW<<JWO#FzQgO<<JWOOQV1G2a1G2aO1XQdO1G2aO#JuQdO1G2aO4iQdO<<JWO1XQdO1G2bP0rQdO'#G[O#KQQdO7+)vO#K_QdO7+)vOOQS'#FT'#FTO0rQdO,5>rO#KgQdO,5>rO#KrQdO,5>rO#K}QdO,5>qO#L`QdO,5>qOOQS1G1Y1G1YOOQS,5;p,5;pOOQV<<Jc<<JcO#LhQdO1G1dOOQS7+)T7+)TP#LmQdO'#FwO#L}QdO1G2OO#MbQdO1G2OO#MrQdO1G2OP#M}QdO'#FxO#N[QdO7+)VO#NlQdO7+)VO#NlQdO7+)VO#NtQdO7+)VO$ UQdO7+(|O8vQdO7+(|OOQSAN>VAN>VO$ oQdO<<LmOOQSAN>cAN>cO0rQdO1G1|O$!PQtO1G1|P$!ZQdO'#FvOOQS1G2R1G2RP$!hQdO'#F{O$!uQdO7+)jO$#`QdO,5>gOOOO-E9z-E9zOOOW<<MT<<MTO$#nQdO7+(fOOQSAN?[AN?[OOQS7+'t7+'tO$$XQdO<<M[OOQS,5<q,5<qO$$jQdO1G4XOOQS-E:T-E:TOOQVAN?lAN?lOOQV1G2_1G2_O4iQdOAN?qO$$xQgOAN?qOOQVAN?xAN?xO4iQdOAN?xOOQV<<JR<<JRO4iQdOAN?rO4iQdO7+'{OOQV7+'{7+'{O1XQdO7+'{OOQVAN?rAN?rOOQS7+'|7+'|O$(sQdO<<MbOOQS1G4^1G4^O0rQdO1G4^OOQS,5<w,5<wO$)QQdO1G4]OOQS-E:Z-E:ZOOQU'#G_'#G_O$)cQfO7+'OO$)nQdO'#F_O$*uQdO7+'jO$+VQdO7+'jOOQS7+'j7+'jO$+bQdO<<LqO$+rQdO<<LqO$+rQdO<<LqO$+zQdO'#H^OOQS<<Lh<<LhO$,UQdO<<LhOOQS7+'h7+'hOOQS'#D|'#D|OOOO1G4R1G4RO$,oQdO1G4RO$,wQdO1G4RP!=hQdO'#GVOOQVG25]G25]O4iQdOG25]OOQVG25dG25dOOQVG25^G25^OOQV<<Kg<<KgO4iQdO<<KgOOQS7+)x7+)xP$-SQdO'#G]OOQU-E:]-E:]OOQV<<Jj<<JjO$-vQtO'#FaOOQS'#Fc'#FcO$.WQdO'#FbO$.xQdO'#FbOOQS'#Fb'#FbO$.}QdO'#IYO$)nQdO'#FiO$)nQdO'#FiO$/fQdO'#FjO$)nQdO'#FkO$/mQdO'#IZOOQS'#IZ'#IZO$0[QdO,5;yOOQS<<KU<<KUO$0dQdO<<KUO$0tQdOANB]O$1UQdOANB]O$1^QdO'#H_OOQS'#H_'#H_O1sQdO'#DcO$1wQdO,5=xOOQSANBSANBSOOOO7+)m7+)mO$2`QdO7+)mOOQVLD*wLD*wOOQVANARANARO5uQ!fO'#GaO$2hQtO,5<SO$)nQdO'#FmOOQS,5<W,5<WOOQS'#Fd'#FdO$3YQdO,5;|O$3_QdO,5;|OOQS'#Fg'#FgO$)nQdO'#G`O$4PQdO,5<QO$4kQdO,5>tO$4{QdO,5>tO1XQdO,5<PO$5^QdO,5<TO$5cQdO,5<TO$)nQdO'#I[O$5hQdO'#I[O$5mQdO,5<UOOQS,5<V,5<VO0rQdO'#FpOOQU1G1e1G1eO4iQdO1G1eOOQSAN@pAN@pO$5rQdOG27wO$6SQdO,59}OOQS1G3d1G3dOOOO<<MX<<MXOOQS,5<{,5<{OOQS-E:_-E:_O$6XQtO'#FaO$6`QdO'#I]O$6nQdO'#I]O$6vQdO,5<XOOQS1G1h1G1hO$6{QdO1G1hO$7QQdO,5<zOOQS-E:^-E:^O$7lQdO,5=OO$8TQdO1G4`OOQS-E:b-E:bOOQS1G1k1G1kOOQS1G1o1G1oO$8eQdO,5>vO$)nQdO,5>vOOQS1G1p1G1pOOQS,5<[,5<[OOQU7+'P7+'PO$+zQdO1G/iO$)nQdO,5<YO$8sQdO,5>wO$8zQdO,5>wOOQS1G1s1G1sOOQS7+'S7+'SP$)nQdO'#GdO$9SQdO1G4bO$9^QdO1G4bO$9fQdO1G4bOOQS7+%T7+%TO$9tQdO1G1tO$:SQtO'#FaO$:ZQdO,5<}OOQS,5<},5<}O$:iQdO1G4cOOQS-E:a-E:aO$)nQdO,5<|O$:pQdO,5<|O$:uQdO7+)|OOQS-E:`-E:`O$;PQdO7+)|O$)nQdO,5<ZP$)nQdO'#GcO$;XQdO1G2hO$)nQdO1G2hP$;gQdO'#GbO$;nQdO<<MhO$;xQdO1G1uO$<WQdO7+(SO8vQdO'#C}O8vQdO,59bO8vQdO,59bO8vQdO,59bO$<fQtO,5=`O8vQdO1G.|O0rQdO1G/XO0rQdO7+$pP$<yQdO'#GOO'vQdO'#GtO$=WQdO,59bO$=]QdO,59bO$=dQdO,59mO$=iQdO1G/UO1sQdO'#DRO8vQdO,59j",
  stateData: "$>S~O%cOS%^OSSOS%]PQ~OPdOVaOfoOhYOopOs!POvqO!PrO!Q{O!T!SO!U!RO!XZO!][O!h`O!r`O!s`O!t`O!{tO!}uO#PvO#RwO#TxO#XyO#ZzO#^|O#_|O#a}O#c!OO#l!QO#o!TO#s!UO#u!VO#z!WO#}hO$P!XO%oRO%pRO%tSO%uWO&Z]O&[]O&]]O&^]O&_]O&`]O&a]O&b]O&c^O&d^O&e^O&f^O&g^O&h^O&i^O&j^O~O%]!YO~OV!aO_!aOa!bOh!iO!X!kO!f!mO%j![O%k!]O%l!^O%m!_O%n!_O%o!`O%p!`O%q!aO%r!aO%s!aO~Ok%xXl%xXm%xXn%xXo%xXp%xXs%xXz%xX{%xX!x%xX#g%xX%[%xX%_%xX%z%xXg%xX!T%xX!U%xX%{%xX!W%xX![%xX!Q%xX#[%xXt%xX!m%xX~P%SOfoOhYO!XZO!][O!h`O!r`O!s`O!t`O%oRO%pRO%tSO%uWO&Z]O&[]O&]]O&^]O&_]O&`]O&a]O&b]O&c^O&d^O&e^O&f^O&g^O&h^O&i^O&j^O~Oz%wX{%wX#g%wX%[%wX%_%wX%z%wX~Ok!pOl!qOm!oOn!oOo!rOp!sOs!tO!x%wX~P)pOV!zOg!|Oo0cOv0qO!PrO~P'vOV#OOo0cOv0qO!W#PO~P'vOV#SOa#TOo0cOv0qO![#UO~P'vOQ#XO%`#XO%a#ZO~OQ#^OR#[O%`#^O%a#`O~OV%iX_%iXa%iXh%iXk%iXl%iXm%iXn%iXo%iXp%iXs%iXz%iX!X%iX!f%iX%j%iX%k%iX%l%iX%m%iX%n%iX%o%iX%p%iX%q%iX%r%iX%s%iXg%iX!T%iX!U%iX~O&Z]O&[]O&]]O&^]O&_]O&`]O&a]O&b]O&c^O&d^O&e^O&f^O&g^O&h^O&i^O&j^O{%iX!x%iX#g%iX%[%iX%_%iX%z%iX%{%iX!W%iX![%iX!Q%iX#[%iXt%iX!m%iX~P,eOz#dO{%hX!x%hX#g%hX%[%hX%_%hX%z%hX~Oo0cOv0qO~P'vO#g#gO%[#iO%_#iO~O%uWO~O!T#nO#u!VO#z!WO#}hO~OopO~P'vOV#sOa#tO%uWO{wP~OV#xOo0cOv0qO!Q#yO~P'vO{#{O!x$QO%z#|O#g!yX%[!yX%_!yX~OV#xOo0cOv0qO#g#SX%[#SX%_#SX~P'vOo0cOv0qO#g#WX%[#WX%_#WX~P'vOh$WO%uWO~O!f$YO!r$YO%uWO~OV$eO~P'vO!U$gO#s$hO#u$iO~O{$jO~OV$qO~P'vOS$sO%[$rO%_$rO%c$tO~OV$}Oa$}Og%POo0cOv0qO~P'vOo0cOv0qO{%SO~P'vO&Y%UO~Oa!bOh!iO!X!kO!f!mOVba_bakbalbambanbaobapbasbazba{ba!xba#gba%[ba%_ba%jba%kba%lba%mba%nba%oba%pba%qba%rba%sba%zbagba!Tba!Uba%{ba!Wba![ba!Qba#[batba!mba~On%ZO~Oo%ZO~P'vOo0cO~P'vOk0eOl0fOm0dOn0dOo0mOp0nOs0rOg%wX!T%wX!U%wX%{%wX!W%wX![%wX!Q%wX#[%wX!m%wX~P)pO%{%]Og%vXz%vX!T%vX!U%vX!W%vX{%vX~Og%_Oz%`O!T%dO!U%cO~Og%_O~Oz%gO!T%dO!U%cO!W&SX~O!W%kO~Oz%lO{%nO!T%dO!U%cO![%}X~O![%rO~O![%sO~OQ#XO%`#XO%a%uO~OV%wOo0cOv0qO!PrO~P'vOQ#^OR#[O%`#^O%a%zO~OV!qa_!qaa!qah!qak!qal!qam!qan!qao!qap!qas!qaz!qa{!qa!X!qa!f!qa!x!qa#g!qa%[!qa%_!qa%j!qa%k!qa%l!qa%m!qa%n!qa%o!qa%p!qa%q!qa%r!qa%s!qa%z!qag!qa!T!qa!U!qa%{!qa!W!qa![!qa!Q!qa#[!qat!qa!m!qa~P#yOz%|O{%ha!x%ha#g%ha%[%ha%_%ha%z%ha~P%SOV&OOopOvqO{%ha!x%ha#g%ha%[%ha%_%ha%z%ha~P'vOz%|O{%ha!x%ha#g%ha%[%ha%_%ha%z%ha~OPdOVaOopOvqO!PrO!Q{O!{tO!}uO#PvO#RwO#TxO#XyO#ZzO#^|O#_|O#a}O#c!OO#g$zX%[$zX%_$zX~P'vO#g#gO%[&TO%_&TO~O!f&UOh&sX%[&sXz&sX#[&sX#g&sX%_&sX#Z&sXg&sX~Oh!iO%[&WO~Okealeameaneaoeapeaseazea{ea!xea#gea%[ea%_ea%zeagea!Tea!Uea%{ea!Wea![ea!Qea#[eatea!mea~P%SOsqazqa{qa#gqa%[qa%_qa%zqa~Ok!pOl!qOm!oOn!oOo!rOp!sO!xqa~PEcO%z&YOz%yX{%yX~O%uWOz%yX{%yX~Oz&]O{wX~O{&_O~Oz%lO#g%}X%[%}X%_%}Xg%}X{%}X![%}X!m%}X%z%}X~OV0lOo0cOv0qO!PrO~P'vO%z#|O#gUa%[Ua%_Ua~Oz&hO#g&PX%[&PX%_&PXn&PX~P%SOz&kO!Q&jO#g#Wa%[#Wa%_#Wa~Oz&lO#[&nO#g&rX%[&rX%_&rXg&rX~O!f$YO!r$YO#Z&qO%uWO~O#Z&qO~Oz&sO#g&tX%[&tX%_&tX~Oz&uO#g&pX%[&pX%_&pX{&pX~O!X&wO%z&xO~Oz&|On&wX~P%SOn'PO~OPdOVaOopOvqO!PrO!Q{O!{tO!}uO#PvO#RwO#TxO#XyO#ZzO#^|O#_|O#a}O#c!OO%['UO~P'vOt'YO#p'WO#q'XOP#naV#naf#nah#nao#nas#nav#na!P#na!Q#na!T#na!U#na!X#na!]#na!h#na!r#na!s#na!t#na!{#na!}#na#P#na#R#na#T#na#X#na#Z#na#^#na#_#na#a#na#c#na#l#na#o#na#s#na#u#na#z#na#}#na$P#na%X#na%o#na%p#na%t#na%u#na&Z#na&[#na&]#na&^#na&_#na&`#na&a#na&b#na&c#na&d#na&e#na&f#na&g#na&h#na&i#na&j#na%Z#na%_#na~Oz'ZO#[']O{&xX~Oh'_O!X&wO~Oh!iO{$jO!X&wO~O{'eO~P%SO%['hO%_'hO~OS'iO%['hO%_'hO~OV!aO_!aOa!bOh!iO!X!kO!f!mO%l!^O%m!_O%n!_O%o!`O%p!`O%q!aO%r!aO%s!aOkWilWimWinWioWipWisWizWi{Wi!xWi#gWi%[Wi%_Wi%jWi%zWigWi!TWi!UWi%{Wi!WWi![Wi!QWi#[WitWi!mWi~O%k!]O~P!#uO%kWi~P!#uOV!aO_!aOa!bOh!iO!X!kO!f!mO%o!`O%p!`O%q!aO%r!aO%s!aOkWilWimWinWioWipWisWizWi{Wi!xWi#gWi%[Wi%_Wi%jWi%kWi%lWi%zWigWi!TWi!UWi%{Wi!WWi![Wi!QWi#[WitWi!mWi~O%m!_O%n!_O~P!&pO%mWi%nWi~P!&pOa!bOh!iO!X!kO!f!mOkWilWimWinWioWipWisWizWi{Wi!xWi#gWi%[Wi%_Wi%jWi%kWi%lWi%mWi%nWi%oWi%pWi%zWigWi!TWi!UWi%{Wi!WWi![Wi!QWi#[WitWi!mWi~OV!aO_!aO%q!aO%r!aO%s!aO~P!)nOVWi_Wi%qWi%rWi%sWi~P!)nO!T%dO!U%cOg&VXz&VX~O%z'kO%{'kO~P,eOz'mOg&UX~Og'oO~Oz'pO{'rO!W&XX~Oo0cOv0qOz'pO{'sO!W&XX~P'vO!W'uO~Om!oOn!oOo!rOp!sOkjisjizji{ji!xji#gji%[ji%_ji%zji~Ol!qO~P!.aOlji~P!.aOk0eOl0fOm0dOn0dOo0mOp0nO~Ot'wO~P!/jOV'|Og'}Oo0cOv0qO~P'vOg'}Oz(OO~Og(QO~O!U(SO~Og(TOz(OO!T%dO!U%cO~P%SOk0eOl0fOm0dOn0dOo0mOp0nOgqa!Tqa!Uqa%{qa!Wqa![qa!Qqa#[qatqa!mqa~PEcOV'|Oo0cOv0qO!W&Sa~P'vOz(WO!W&Sa~O!W(XO~Oz(WO!T%dO!U%cO!W&Sa~P%SOV(]Oo0cOv0qO![%}a#g%}a%[%}a%_%}ag%}a{%}a!m%}a%z%}a~P'vOz(^O![%}a#g%}a%[%}a%_%}ag%}a{%}a!m%}a%z%}a~O![(aO~Oz(^O!T%dO!U%cO![%}a~P%SOz(dO!T%dO!U%cO![&Ta~P%SOz(gO{&lX![&lX!m&lX%z&lX~O{(kO![(mO!m(nO%z(jO~OV&OOopOvqO{%hi!x%hi#g%hi%[%hi%_%hi%z%hi~P'vOz(pO{%hi!x%hi#g%hi%[%hi%_%hi%z%hi~O!f&UOh&sa%[&saz&sa#[&sa#g&sa%_&sa#Z&sag&sa~O%[(uO~OV#sOa#tO%uWO~Oz&]O{wa~OopOvqO~P'vOz(^O#g%}a%[%}a%_%}ag%}a{%}a![%}a!m%}a%z%}a~P%SOz(zO#g%hX%[%hX%_%hX%z%hX~O%z#|O#gUi%[Ui%_Ui~O#g&Pa%[&Pa%_&Pan&Pa~P'vOz(}O#g&Pa%[&Pa%_&Pan&Pa~O%uWO#g&ra%[&ra%_&rag&ra~Oz)SO#g&ra%[&ra%_&rag&ra~Og)VO~OV)WOh$WO%uWO~O#Z)XO~O%uWO#g&ta%[&ta%_&ta~Oz)ZO#g&ta%[&ta%_&ta~Oo0cOv0qO#g&pa%[&pa%_&pa{&pa~P'vOz)^O#g&pa%[&pa%_&pa{&pa~OV)`Oa)`O%uWO~O%z)eO~Ot)hO#j)gOP#hiV#hif#hih#hio#his#hiv#hi!P#hi!Q#hi!T#hi!U#hi!X#hi!]#hi!h#hi!r#hi!s#hi!t#hi!{#hi!}#hi#P#hi#R#hi#T#hi#X#hi#Z#hi#^#hi#_#hi#a#hi#c#hi#l#hi#o#hi#s#hi#u#hi#z#hi#}#hi$P#hi%X#hi%o#hi%p#hi%t#hi%u#hi&Z#hi&[#hi&]#hi&^#hi&_#hi&`#hi&a#hi&b#hi&c#hi&d#hi&e#hi&f#hi&g#hi&h#hi&i#hi&j#hi%Z#hi%_#hi~Ot)iOP#kiV#kif#kih#kio#kis#kiv#ki!P#ki!Q#ki!T#ki!U#ki!X#ki!]#ki!h#ki!r#ki!s#ki!t#ki!{#ki!}#ki#P#ki#R#ki#T#ki#X#ki#Z#ki#^#ki#_#ki#a#ki#c#ki#l#ki#o#ki#s#ki#u#ki#z#ki#}#ki$P#ki%X#ki%o#ki%p#ki%t#ki%u#ki&Z#ki&[#ki&]#ki&^#ki&_#ki&`#ki&a#ki&b#ki&c#ki&d#ki&e#ki&f#ki&g#ki&h#ki&i#ki&j#ki%Z#ki%_#ki~OV)kOn&wa~P'vOz)lOn&wa~Oz)lOn&wa~P%SOn)pO~O%Y)tO~Ot)wO#p'WO#q)vOP#niV#nif#nih#nio#nis#niv#ni!P#ni!Q#ni!T#ni!U#ni!X#ni!]#ni!h#ni!r#ni!s#ni!t#ni!{#ni!}#ni#P#ni#R#ni#T#ni#X#ni#Z#ni#^#ni#_#ni#a#ni#c#ni#l#ni#o#ni#s#ni#u#ni#z#ni#}#ni$P#ni%X#ni%o#ni%p#ni%t#ni%u#ni&Z#ni&[#ni&]#ni&^#ni&_#ni&`#ni&a#ni&b#ni&c#ni&d#ni&e#ni&f#ni&g#ni&h#ni&i#ni&j#ni%Z#ni%_#ni~OV)zOo0cOv0qO{$jO~P'vOo0cOv0qO{&xa~P'vOz*OO{&xa~OV*SOa*TOg*WO%q*UO%uWO~O{$jO&{*YO~Oh'_O~Oh!iO{$jO~O%[*_O~O%[*aO%_*aO~OV$}Oa$}Oo0cOv0qOg&Ua~P'vOz*dOg&Ua~Oo0cOv0qO{*gO!W&Xa~P'vOz*hO!W&Xa~Oo0cOv0qOz*hO{*kO!W&Xa~P'vOo0cOv0qOz*hO!W&Xa~P'vOz*hO{*kO!W&Xa~Om0dOn0dOo0mOp0nOgjikjisjizji!Tji!Uji%{ji!Wji{ji![ji#gji%[ji%_ji!Qji#[jitji!mji%zji~Ol0fO~P!NkOlji~P!NkOV'|Og*pOo0cOv0qO~P'vOn*rO~Og*pOz*tO~Og*uO~OV'|Oo0cOv0qO!W&Si~P'vOz*vO!W&Si~O!W*wO~OV(]Oo0cOv0qO![%}i#g%}i%[%}i%_%}ig%}i{%}i!m%}i%z%}i~P'vOz*zO!T%dO!U%cO![&Ti~Oz*}O![%}i#g%}i%[%}i%_%}ig%}i{%}i!m%}i%z%}i~O![+OO~Oa+QOo0cOv0qO![&Ti~P'vOz*zO![&Ti~O![+SO~OV+UOo0cOv0qO{&la![&la!m&la%z&la~P'vOz+VO{&la![&la!m&la%z&la~O!]+YO&n+[O![!nX~O![+^O~O{(kO![+_O~O{(kO![+_O!m+`O~OV&OOopOvqO{%hq!x%hq#g%hq%[%hq%_%hq%z%hq~P'vOz$ri{$ri!x$ri#g$ri%[$ri%_$ri%z$ri~P%SOV&OOopOvqO~P'vOV&OOo0cOv0qO#g%ha%[%ha%_%ha%z%ha~P'vOz+aO#g%ha%[%ha%_%ha%z%ha~Oz$ia#g$ia%[$ia%_$ian$ia~P%SO#g&Pi%[&Pi%_&Pin&Pi~P'vOz+dO#g#Wq%[#Wq%_#Wq~O#[+eOz$va#g$va%[$va%_$vag$va~O%uWO#g&ri%[&ri%_&rig&ri~Oz+gO#g&ri%[&ri%_&rig&ri~OV+iOh$WO%uWO~O%uWO#g&ti%[&ti%_&ti~Oo0cOv0qO#g&pi%[&pi%_&pi{&pi~P'vO{#{Oz#eX!W#eX~Oz+mO!W&uX~O!W+oO~Ot+rO#j)gOP#hqV#hqf#hqh#hqo#hqs#hqv#hq!P#hq!Q#hq!T#hq!U#hq!X#hq!]#hq!h#hq!r#hq!s#hq!t#hq!{#hq!}#hq#P#hq#R#hq#T#hq#X#hq#Z#hq#^#hq#_#hq#a#hq#c#hq#l#hq#o#hq#s#hq#u#hq#z#hq#}#hq$P#hq%X#hq%o#hq%p#hq%t#hq%u#hq&Z#hq&[#hq&]#hq&^#hq&_#hq&`#hq&a#hq&b#hq&c#hq&d#hq&e#hq&f#hq&g#hq&h#hq&i#hq&j#hq%Z#hq%_#hq~On$|az$|a~P%SOV)kOn&wi~P'vOz+yOn&wi~Oz,TO{$jO#[,TO~O#q,VOP#nqV#nqf#nqh#nqo#nqs#nqv#nq!P#nq!Q#nq!T#nq!U#nq!X#nq!]#nq!h#nq!r#nq!s#nq!t#nq!{#nq!}#nq#P#nq#R#nq#T#nq#X#nq#Z#nq#^#nq#_#nq#a#nq#c#nq#l#nq#o#nq#s#nq#u#nq#z#nq#}#nq$P#nq%X#nq%o#nq%p#nq%t#nq%u#nq&Z#nq&[#nq&]#nq&^#nq&_#nq&`#nq&a#nq&b#nq&c#nq&d#nq&e#nq&f#nq&g#nq&h#nq&i#nq&j#nq%Z#nq%_#nq~O#[,WOz%Oa{%Oa~Oo0cOv0qO{&xi~P'vOz,YO{&xi~O{#{O%z,[Og&zXz&zX~O%uWOg&zXz&zX~Oz,`Og&yX~Og,bO~O%Y,eO~O!T%dO!U%cOg&Viz&Vi~OV$}Oa$}Oo0cOv0qOg&Ui~P'vO{,hOz$la!W$la~Oo0cOv0qO{,iOz$la!W$la~P'vOo0cOv0qO{*gO!W&Xi~P'vOz,lO!W&Xi~Oo0cOv0qOz,lO!W&Xi~P'vOz,lO{,oO!W&Xi~Og$hiz$hi!W$hi~P%SOV'|Oo0cOv0qO~P'vOn,qO~OV'|Og,rOo0cOv0qO~P'vOV'|Oo0cOv0qO!W&Sq~P'vOz$gi![$gi#g$gi%[$gi%_$gig$gi{$gi!m$gi%z$gi~P%SOV(]Oo0cOv0qO~P'vOa+QOo0cOv0qO![&Tq~P'vOz,sO![&Tq~O![,tO~OV(]Oo0cOv0qO![%}q#g%}q%[%}q%_%}qg%}q{%}q!m%}q%z%}q~P'vO{,uO~OV+UOo0cOv0qO{&li![&li!m&li%z&li~P'vOz,zO{&li![&li!m&li%z&li~O!]+YO&n+[O![!na~O{(kO![,}O~OV&OOo0cOv0qO#g%hi%[%hi%_%hi%z%hi~P'vOz-OO#g%hi%[%hi%_%hi%z%hi~O%uWO#g&rq%[&rq%_&rqg&rq~Oz-RO#g&rq%[&rq%_&rqg&rq~OV)`Oa)`O%uWO!W&ua~Oz-TO!W&ua~On$|iz$|i~P%SOV)kO~P'vOV)kOn&wq~P'vOt-XOP#myV#myf#myh#myo#mys#myv#my!P#my!Q#my!T#my!U#my!X#my!]#my!h#my!r#my!s#my!t#my!{#my!}#my#P#my#R#my#T#my#X#my#Z#my#^#my#_#my#a#my#c#my#l#my#o#my#s#my#u#my#z#my#}#my$P#my%X#my%o#my%p#my%t#my%u#my&Z#my&[#my&]#my&^#my&_#my&`#my&a#my&b#my&c#my&d#my&e#my&f#my&g#my&h#my&i#my&j#my%Z#my%_#my~O%Z-]O%_-]O~P`O#q-^OP#nyV#nyf#nyh#nyo#nys#nyv#ny!P#ny!Q#ny!T#ny!U#ny!X#ny!]#ny!h#ny!r#ny!s#ny!t#ny!{#ny!}#ny#P#ny#R#ny#T#ny#X#ny#Z#ny#^#ny#_#ny#a#ny#c#ny#l#ny#o#ny#s#ny#u#ny#z#ny#}#ny$P#ny%X#ny%o#ny%p#ny%t#ny%u#ny&Z#ny&[#ny&]#ny&^#ny&_#ny&`#ny&a#ny&b#ny&c#ny&d#ny&e#ny&f#ny&g#ny&h#ny&i#ny&j#ny%Z#ny%_#ny~Oz-aO{$jO#[-aO~Oo0cOv0qO{&xq~P'vOz-dO{&xq~O%z,[Og&zaz&za~O{#{Og&zaz&za~OV*SOa*TO%q*UO%uWOg&ya~Oz-hOg&ya~O$S-lO~OV$}Oa$}Oo0cOv0qO~P'vOo0cOv0qO{-mOz$li!W$li~P'vOo0cOv0qOz$li!W$li~P'vO{-mOz$li!W$li~Oo0cOv0qO{*gO~P'vOo0cOv0qO{*gO!W&Xq~P'vOz-pO!W&Xq~Oo0cOv0qOz-pO!W&Xq~P'vOs-sO!T%dO!U%cOg&Oq!W&Oq![&Oqz&Oq~P!/jOa+QOo0cOv0qO![&Ty~P'vOz$ji![$ji~P%SOa+QOo0cOv0qO~P'vOV+UOo0cOv0qO~P'vOV+UOo0cOv0qO{&lq![&lq!m&lq%z&lq~P'vO{(kO![-xO!m-yO%z-wO~OV&OOo0cOv0qO#g%hq%[%hq%_%hq%z%hq~P'vO%uWO#g&ry%[&ry%_&ryg&ry~OV)`Oa)`O%uWO!W&ui~Ot-}OP#m!RV#m!Rf#m!Rh#m!Ro#m!Rs#m!Rv#m!R!P#m!R!Q#m!R!T#m!R!U#m!R!X#m!R!]#m!R!h#m!R!r#m!R!s#m!R!t#m!R!{#m!R!}#m!R#P#m!R#R#m!R#T#m!R#X#m!R#Z#m!R#^#m!R#_#m!R#a#m!R#c#m!R#l#m!R#o#m!R#s#m!R#u#m!R#z#m!R#}#m!R$P#m!R%X#m!R%o#m!R%p#m!R%t#m!R%u#m!R&Z#m!R&[#m!R&]#m!R&^#m!R&_#m!R&`#m!R&a#m!R&b#m!R&c#m!R&d#m!R&e#m!R&f#m!R&g#m!R&h#m!R&i#m!R&j#m!R%Z#m!R%_#m!R~Oo0cOv0qO{&xy~P'vOV*SOa*TO%q*UO%uWOg&yi~O$S-lO%Z.VO%_.VO~OV.aOh._O!X.^O!].`O!h.YO!s.[O!t.[O%p.XO%uWO&Z]O&[]O&]]O&^]O&_]O&`]O&a]O&b]O~Oo0cOv0qOz$lq!W$lq~P'vO{.fOz$lq!W$lq~Oo0cOv0qO{*gO!W&Xy~P'vOz.gO!W&Xy~Oo0cOv.kO~P'vOs-sO!T%dO!U%cOg&Oy!W&Oy![&Oyz&Oy~P!/jO{(kO![.nO~O{(kO![.nO!m.oO~OV*SOa*TO%q*UO%uWO~Oh.tO!f.rOz$TX#[$TX%j$TXg$TX~Os$TX{$TX!W$TX![$TX~P$-bO%o.vO%p.vOs$UXz$UX{$UX#[$UX%j$UX!W$UXg$UX![$UX~O!h.xO~Oz.|O#[/OO%j.yOs&|X{&|X!W&|Xg&|X~Oa/RO~P$)zOh.tOs&}Xz&}X{&}X#[&}X%j&}X!W&}Xg&}X![&}X~Os/VO{$jO~Oo0cOv0qOz$ly!W$ly~P'vOo0cOv0qO{*gO!W&X!R~P'vOz/ZO!W&X!R~Og&RXs&RX!T&RX!U&RX!W&RX![&RXz&RX~P!/jOs-sO!T%dO!U%cOg&Qa!W&Qa![&Qaz&Qa~O{(kO![/^O~O!f.rOh$[as$[az$[a{$[a#[$[a%j$[a!W$[ag$[a![$[a~O!h/eO~O%o.vO%p.vOs$Uaz$Ua{$Ua#[$Ua%j$Ua!W$Uag$Ua![$Ua~O%j.yOs$Yaz$Ya{$Ya#[$Ya!W$Yag$Ya![$Ya~Os&|a{&|a!W&|ag&|a~P$)nOz/jOs&|a{&|a!W&|ag&|a~O!W/mO~Og/mO~O{/oO~O![/pO~Oo0cOv0qO{*gO!W&X!Z~P'vO{/sO~O%z/tO~P$-bOz/uO#[/OO%j.yOg'PX~Oz/uOg'PX~Og/wO~O!h/xO~O#[/OOs%Saz%Sa{%Sa%j%Sa!W%Sag%Sa![%Sa~O#[/OO%j.yOs%Waz%Wa{%Wa!W%Wag%Wa~Os&|i{&|i!W&|ig&|i~P$)nOz/zO#[/OO%j.yO!['Oa~Og'Pa~P$)nOz0SOg'Pa~Oa0UO!['Oi~P$)zOz0WO!['Oi~Oz0WO#[/OO%j.yO!['Oi~O#[/OO%j.yOg$biz$bi~O%z0ZO~P$-bO#[/OO%j.yOg%Vaz%Va~Og'Pi~P$)nO{0^O~Oa0UO!['Oq~P$)zOz0`O!['Oq~O#[/OO%j.yOz%Ui![%Ui~Oa0UO~P$)zOa0UO!['Oy~P$)zO#[/OO%j.yOg$ciz$ci~O#[/OO%j.yOz%Uq![%Uq~Oz+aO#g%ha%[%ha%_%ha%z%ha~P%SOV&OOo0cOv0qO~P'vOn0hO~Oo0hO~P'vO{0iO~Ot0jO~P!/jO&]&Z&j&h&i&g&f&d&e&c&b&`&a&_&^&[%u~",
  goto: "!=j'QPPPPPP'RP'Z*s+[+t,_,y-fP.SP'Z.r.r'ZPPP'Z2[PPPPPP2[5PPP5PP7b7k=sPP=v>h>kPP'Z'ZPP>zPP'Z'ZPP'Z'Z'Z'Z'Z?O?w'ZP?zP@QDXGuGyPG|HWH['ZPPPH_Hk'RP'R'RP'RP'RP'RP'RP'R'R'RP'RPP'RPP'RP'RPHqH}IVPI^IdPI^PI^I^PPPI^PKrPK{LVL]KrPI^LfPI^PLmLsPLwM]MzNeLwLwNkNxLwLwLwLw! ^! d! g! l! o! y!!P!!]!!o!!u!#P!#V!#s!#y!$P!$Z!$a!$g!$y!%T!%Z!%a!%k!%q!%w!%}!&T!&Z!&e!&k!&u!&{!'U!'[!'k!'s!'}!(UPPPPPPPPPPP!([!(_!(e!(n!(x!)TPPPPPPPPPPPP!-u!/Z!3^!6oPP!6w!7W!7a!8Y!8P!8c!8i!8l!8o!8r!8z!9jPPPPPPPPPPPPPPPPP!9m!9q!9wP!:]!:a!:m!:v!;S!;j!;m!;p!;v!;|!<S!<VP!<_!<h!=d!=g]eOn#g$j)t,P'}`OTYZ[adnoprtxy}!P!Q!R!U!X!c!d!e!f!g!h!i!k!o!p!q!s!t!z#O#S#T#[#d#g#x#y#{#}$Q$e$g$h$j$q$}%S%Z%^%`%c%g%l%n%w%|&O&Z&_&h&j&k&u&x&|'P'W'Z'l'm'p'r's'w'|(O(S(W(](^(d(g(p(r(z(})^)e)g)k)l)p)t)z*O*Y*d*g*h*k*q*r*t*v*y*z*}+Q+U+V+Y+a+c+d+k+x+y,P,X,Y,],g,h,i,k,l,o,q,s,u,w,y,z-O-d-f-m-p-s.f.g/V/Z/s0c0d0e0f0h0i0j0k0l0n0r{!cQ#c#p$R$d$p%e%j%p%q&`'O'g(q(|)j*o*x+w,v0g}!dQ#c#p$R$d$p$u%e%j%p%q&`'O'g(q(|)j*o*x+w,v0g!P!eQ#c#p$R$d$p$u$v%e%j%p%q&`'O'g(q(|)j*o*x+w,v0g!R!fQ#c#p$R$d$p$u$v$w%e%j%p%q&`'O'g(q(|)j*o*x+w,v0g!T!gQ#c#p$R$d$p$u$v$w$x%e%j%p%q&`'O'g(q(|)j*o*x+w,v0g!V!hQ#c#p$R$d$p$u$v$w$x$y%e%j%p%q&`'O'g(q(|)j*o*x+w,v0g!Z!hQ!n#c#p$R$d$p$u$v$w$x$y$z%e%j%p%q&`'O'g(q(|)j*o*x+w,v0g'}TOTYZ[adnoprtxy}!P!Q!R!U!X!c!d!e!f!g!h!i!k!o!p!q!s!t!z#O#S#T#[#d#g#x#y#{#}$Q$e$g$h$j$q$}%S%Z%^%`%c%g%l%n%w%|&O&Z&_&h&j&k&u&x&|'P'W'Z'l'm'p'r's'w'|(O(S(W(](^(d(g(p(r(z(})^)e)g)k)l)p)t)z*O*Y*d*g*h*k*q*r*t*v*y*z*}+Q+U+V+Y+a+c+d+k+x+y,P,X,Y,],g,h,i,k,l,o,q,s,u,w,y,z-O-d-f-m-p-s.f.g/V/Z/s0c0d0e0f0h0i0j0k0l0n0r&eVOYZ[dnprxy}!P!Q!U!i!k!o!p!q!s!t#[#d#g#y#{#}$Q$h$j$}%S%Z%^%`%g%l%n%w%|&Z&_&j&k&u&x'P'W'Z'l'm'p'r's'w(O(W(^(d(g(p(r(z)^)e)g)p)t)z*O*Y*d*g*h*k*q*r*t*v*y*z*}+U+V+Y+a+d+k,P,X,Y,],g,h,i,k,l,o,q,s,u,w,y,z-O-d-f-m-p-s.f.g/V/Z/s0c0d0e0f0h0i0j0k0n0r%oXOYZ[dnrxy}!P!Q!U!i!k#[#d#g#y#{#}$Q$h$j$}%S%^%`%g%l%n%w%|&Z&_&j&k&u&x'P'W'Z'l'm'p'r's'w(O(W(^(d(g(p(r(z)^)e)g)p)t)z*O*Y*d*g*h*k*q*t*v*y*z*}+U+V+Y+a+d+k,P,X,Y,],g,h,i,k,l,o,s,u,w,y,z-O-d-f-m-p.f.g/V/Z0i0j0kQ#vqQ/[.kR0o0q't`OTYZ[adnoprtxy}!P!Q!R!U!X!c!d!e!f!g!h!k!o!p!q!s!t!z#O#S#T#[#d#g#x#y#{#}$Q$e$g$h$j$q$}%S%Z%^%`%c%g%l%n%w%|&O&Z&_&h&j&k&u&x&|'P'W'Z'l'p'r's'w'|(O(S(W(](^(d(g(p(r(z(})^)e)g)k)l)p)t)z*O*Y*g*h*k*q*r*t*v*y*z*}+Q+U+V+Y+a+c+d+k+x+y,P,X,Y,],h,i,k,l,o,q,s,u,w,y,z-O-d-f-m-p-s.f.g/V/Z/s0c0d0e0f0h0i0j0k0l0n0rh#jhz{$W$Z&l&q)S)X+f+g-RW#rq&].k0qQ$]|Q$a!OQ$n!VQ$o!WW$|!i'm*d,gS&[#s#tQ'S$iQ(s&UQ)U&nU)Y&s)Z+jW)a&w+m-T-{Q*Q']W*R'_,`-h.TQ+l)`S,_*S*TQ-Q+eQ-_,TQ-c,WQ.R-al.W-l.^._.a.z.|/R/j/o/t/y0U0Z0^Q/S.`Q/a.tQ/l/OU0P/u0S0[X0V/z0W0_0`R&Z#r!_!wYZ!P!Q!k%S%`%g'p'r's(O(W)g*g*h*k*q*t*v,h,i,k,l,o-m-p.f.g/ZR%^!vQ!{YQ%x#[Q&d#}Q&g$QR,{+YT.j-s/s!Y!jQ!n#c#p$R$d$p$u$v$w$x$y$z%e%j%p%q&`'O'g(q(|)j*o*x+w,v0gQ&X#kQ'c$oR*^'dR'l$|Q%V!mR/_.r'|_OTYZ[adnoprtxy}!P!Q!R!U!X!c!d!e!f!g!h!i!k!o!p!q!s!t!z#O#S#T#[#d#g#x#y#{#}$Q$e$g$h$j$q$}%S%Z%^%`%c%g%l%n%w%|&O&Z&_&h&j&k&u&x&|'P'W'Z'l'm'p'r's'w'|(O(S(W(](^(d(g(p(r(z(})^)e)g)k)l)p)t)z*O*Y*d*g*h*k*q*r*t*v*y*z*}+Q+U+V+Y+a+c+d+k+x+y,P,X,Y,],g,h,i,k,l,o,q,s,u,w,y,z-O-d-f-m-p-s.f.g/V/Z/s0c0d0e0f0h0i0j0k0l0n0rS#a_#b!P.[-l.^._.`.a.t.z.|/R/j/o/t/u/y/z0S0U0W0Z0[0^0_0`'|_OTYZ[adnoprtxy}!P!Q!R!U!X!c!d!e!f!g!h!i!k!o!p!q!s!t!z#O#S#T#[#d#g#x#y#{#}$Q$e$g$h$j$q$}%S%Z%^%`%c%g%l%n%w%|&O&Z&_&h&j&k&u&x&|'P'W'Z'l'm'p'r's'w'|(O(S(W(](^(d(g(p(r(z(})^)e)g)k)l)p)t)z*O*Y*d*g*h*k*q*r*t*v*y*z*}+Q+U+V+Y+a+c+d+k+x+y,P,X,Y,],g,h,i,k,l,o,q,s,u,w,y,z-O-d-f-m-p-s.f.g/V/Z/s0c0d0e0f0h0i0j0k0l0n0rT#a_#bT#^^#_R(o%xa(l%x(n(o+`,{-y-z.oT+[(k+]R-z,{Q$PsQ+l)aQ,^*RR-e,_X#}s$O$P&fQ&y$aQ'a$nQ'd$oR)s'SQ)b&wV-S+m-T-{ZgOn$j)t,PXkOn)t,PQ$k!TQ&z$bQ&{$cQ'^$mQ'b$oQ)q'RQ)x'WQ){'XQ)|'YQ*Z'`S*]'c'dQ+s)gQ+u)hQ+v)iQ+z)oS+|)r*[Q,Q)vQ,R)wS,S)y)zQ,d*^Q-V+rQ-W+tQ-Y+{S-Z+},OQ-`,UQ-b,VQ-|-XQ.O-[Q.P-^Q.Q-_Q.p-}Q.q.RQ/W.dR/r/XWkOn)t,PR#mjQ'`$nS)r'S'aR,O)sQ,]*RR-f,^Q*['`Q+})rR-[,OZiOjn)t,PQ'f$pR*`'gT-j,e-ku.c-l.^._.a.t.z.|/R/j/o/t/u/y0S0U0Z0[0^t.c-l.^._.a.t.z.|/R/j/o/t/u/y0S0U0Z0[0^Q/S.`X0V/z0W0_0`!P.Z-l.^._.`.a.t.z.|/R/j/o/t/u/y/z0S0U0W0Z0[0^0_0`Q.w.YR/f.xg.z.].{/b/i/n/|0O0Q0]0a0bu.b-l.^._.a.t.z.|/R/j/o/t/u/y0S0U0Z0[0^X.u.W.b/a0PR/c.tV0R/u0S0[R/X.dQnOS#on,PR,P)tQ&^#uR(x&^S%m#R#wS(_%m(bT(b%p&`Q%a!yQ%h!}W(P%a%h(U(YQ(U%eR(Y%jQ&i$RR)O&iQ(e%qQ*{(`T+R(e*{Q'n%OR*e'nS'q%R%SY*i'q*j,m-q.hU*j'r's'tU,m*k*l*mS-q,n,oR.h-rQ#Y]R%t#YQ#_^R%y#_Q(h%vS+W(h+XR+X(iQ+](kR,|+]Q#b_R%{#bQ#ebQ%}#cW&Q#e%}({+bQ({&cR+b0gQ$OsS&e$O&fR&f$PQ&v$_R)_&vQ&V#jR(t&VQ&m$VS)T&m+hR+h)UQ$Z{R&p$ZQ&t$]R)[&tQ+n)bR-U+nQ#hfR&S#hQ)f&zR+q)fQ&}$dS)m&})nR)n'OQ'V$kR)u'VQ'[$lS*P'[,ZR,Z*QQ,a*VR-i,aWjOn)t,PR#ljQ-k,eR.U-kd.{.]/b/i/n/|0O0Q0]0a0bR/h.{U.s.W/a0PR/`.sQ/{/nS0X/{0YR0Y/|S/v/b/cR0T/vQ.}.]R/k.}R!ZPXmOn)t,PWlOn)t,PR'T$jYfOn$j)t,PR&R#g[sOn#g$j)t,PR&d#}&dQOYZ[dnprxy}!P!Q!U!i!k!o!p!q!s!t#[#d#g#y#{#}$Q$h$j$}%S%Z%^%`%g%l%n%w%|&Z&_&j&k&u&x'P'W'Z'l'm'p'r's'w(O(W(^(d(g(p(r(z)^)e)g)p)t)z*O*Y*d*g*h*k*q*r*t*v*y*z*}+U+V+Y+a+d+k,P,X,Y,],g,h,i,k,l,o,q,s,u,w,y,z-O-d-f-m-p-s.f.g/V/Z/s0c0d0e0f0h0i0j0k0n0rQ!nTQ#caQ#poU$Rt%c(SS$d!R$gQ$p!XQ$u!cQ$v!dQ$w!eQ$x!fQ$y!gQ$z!hQ%e!zQ%j#OQ%p#SQ%q#TQ&`#xQ'O$eQ'g$qQ(q&OU(|&h(}+cW)j&|)l+x+yQ*o'|Q*x(]Q+w)kQ,v+QR0g0lQ!yYQ!}ZQ$b!PQ$c!QQ%R!kQ't%S^'{%`%g(O(W*q*t*v^*f'p*h,k,l-p.g/ZQ*l'rQ*m'sQ+t)gQ,j*gQ,n*kQ-n,hQ-o,iQ-r,oQ.e-mR/Y.f[bOn#g$j)t,P!^!vYZ!P!Q!k%S%`%g'p'r's(O(W)g*g*h*k*q*t*v,h,i,k,l,o-m-p.f.g/ZQ#R[Q#fdS#wrxQ$UyW$_}$Q'P)pS$l!U$hW${!i'm*d,gS%v#[+Y`&P#d%|(p(r(z+a-O0kQ&a#yQ&b#{Q&c#}Q'j$}Q'z%^W([%l(^*y*}Q(`%nQ(i%wQ(v&ZS(y&_0iQ)P&jQ)Q&kU)]&u)^+kQ)d&xQ)y'WY)}'Z*O,X,Y-dQ*b'lS*n'w0jW+P(d*z,s,wW+T(g+V,y,zQ+p)eQ,U)zQ,c*YQ,x+UQ-P+dQ-e,]Q-v,uQ.S-fR/q/VhUOn#d#g$j%|&_'w(p(r)t,P%U!uYZ[drxy}!P!Q!U!i!k#[#y#{#}$Q$h$}%S%^%`%g%l%n%w&Z&j&k&u&x'P'W'Z'l'm'p'r's(O(W(^(d(g(z)^)e)g)p)z*O*Y*d*g*h*k*q*t*v*y*z*}+U+V+Y+a+d+k,X,Y,],g,h,i,k,l,o,s,u,w,y,z-O-d-f-m-p.f.g/V/Z0i0j0kQ#qpW%W!o!s0d0nQ%X!pQ%Y!qQ%[!tQ%f0cS'v%Z0hQ'x0eQ'y0fQ,p*rQ-u,qS.i-s/sR0p0rU#uq.k0qR(w&][cOn#g$j)t,PZ!xY#[#}$Q+YQ#W[Q#zrR$TxQ%b!yQ%i!}Q%o#RQ'j${Q(V%eQ(Z%jQ(c%pQ(f%qQ*|(`Q,f*bQ-t,pQ.m-uR/].lQ$StQ(R%cR*s(SQ.l-sR/}/sR#QZR#V[R%Q!iQ%O!iV*c'm*d,g!Z!lQ!n#c#p$R$d$p$u$v$w$x$y$z%e%j%p%q&`'O'g(q(|)j*o*x+w,v0gR%T!kT#]^#_Q%x#[R,{+YQ(m%xS+_(n(oQ,}+`Q-x,{S.n-y-zR/^.oT+Z(k+]Q$`}Q&g$QQ)o'PR+{)pQ$XzQ)W&qR+i)XQ$XzQ&o$WQ)W&qR+i)XQ#khW$Vz$W&q)XQ$[{Q&r$ZZ)R&l)S+f+g-RR$^|R)c&wXlOn)t,PQ$f!RR'Q$gQ$m!UR'R$hR*X'_Q*V'_V-g,`-h.TQ.d-lQ/P.^R/Q._U.]-l.^._Q/U.aQ/b.tQ/g.zU/i.|/j/yQ/n/RQ/|/oQ0O/tU0Q/u0S0[Q0]0UQ0a0ZR0b0^R/T.`R/d.t",
  nodeNames: "\u26A0 print Escape { Comment Script AssignStatement * BinaryExpression BitOp BitOp BitOp BitOp ArithOp ArithOp @ ArithOp ** UnaryExpression ArithOp BitOp AwaitExpression await ) ( ParenthesizedExpression BinaryExpression or and CompareOp in not is UnaryExpression ConditionalExpression if else LambdaExpression lambda ParamList VariableName AssignOp , : NamedExpression AssignOp YieldExpression yield from TupleExpression ComprehensionExpression async for LambdaExpression ] [ ArrayExpression ArrayComprehensionExpression } { DictionaryExpression DictionaryComprehensionExpression SetExpression SetComprehensionExpression CallExpression ArgList AssignOp MemberExpression . PropertyName Number String FormatString FormatReplacement FormatSelfDoc FormatConversion FormatSpec FormatReplacement FormatSelfDoc ContinuedString Ellipsis None Boolean TypeDef AssignOp UpdateStatement UpdateOp ExpressionStatement DeleteStatement del PassStatement pass BreakStatement break ContinueStatement continue ReturnStatement return YieldStatement PrintStatement RaiseStatement raise ImportStatement import as ScopeStatement global nonlocal AssertStatement assert TypeDefinition type TypeParamList TypeParam StatementGroup ; IfStatement Body elif WhileStatement while ForStatement TryStatement try except finally WithStatement with FunctionDefinition def ParamList AssignOp TypeDef ClassDefinition class DecoratedStatement Decorator At MatchStatement match MatchBody MatchClause case CapturePattern LiteralPattern ArithOp ArithOp AsPattern OrPattern LogicOp AttributePattern SequencePattern MappingPattern StarPattern ClassPattern PatternArgList KeywordPattern KeywordPattern Guard",
  maxTerm: 277,
  context: trackIndent,
  nodeProps: [
    ["isolate", -5, 4, 71, 72, 73, 77, ""],
    ["group", -15, 6, 85, 87, 88, 90, 92, 94, 96, 98, 99, 100, 102, 105, 108, 110, "Statement Statement", -22, 8, 18, 21, 25, 40, 49, 50, 56, 57, 60, 61, 62, 63, 64, 67, 70, 71, 72, 79, 80, 81, 82, "Expression", -10, 114, 116, 119, 121, 122, 126, 128, 133, 135, 138, "Statement", -9, 143, 144, 147, 148, 150, 151, 152, 153, 154, "Pattern"],
    ["openedBy", 23, "(", 54, "[", 58, "{"],
    ["closedBy", 24, ")", 55, "]", 59, "}"]
  ],
  propSources: [pythonHighlighting],
  skippedNodes: [0, 4],
  repeatNodeCount: 34,
  tokenData: "!2|~R!`OX%TXY%oY[%T[]%o]p%Tpq%oqr'ars)Yst*xtu%Tuv,dvw-hwx.Uxy/tyz0[z{0r{|2S|}2p}!O3W!O!P4_!P!Q:Z!Q!R;k!R![>_![!]Do!]!^Es!^!_FZ!_!`Gk!`!aHX!a!b%T!b!cIf!c!dJU!d!eK^!e!hJU!h!i!#f!i!tJU!t!u!,|!u!wJU!w!x!.t!x!}JU!}#O!0S#O#P&o#P#Q!0j#Q#R!1Q#R#SJU#S#T%T#T#UJU#U#VK^#V#YJU#Y#Z!#f#Z#fJU#f#g!,|#g#iJU#i#j!.t#j#oJU#o#p!1n#p#q!1s#q#r!2a#r#s!2f#s$g%T$g;'SJU;'S;=`KW<%lOJU`%YT&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%T`%lP;=`<%l%To%v]&n`%c_OX%TXY%oY[%T[]%o]p%Tpq%oq#O%T#O#P&o#P#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%To&tX&n`OY%TYZ%oZ]%T]^%o^#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tc'f[&n`O!_%T!_!`([!`#T%T#T#U(r#U#f%T#f#g(r#g#h(r#h#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tc(cTmR&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tc(yT!mR&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk)aV&n`&[ZOr%Trs)vs#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk){V&n`Or%Trs*bs#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk*iT&n`&^ZO#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%To+PZS_&n`OY*xYZ%TZ]*x]^%T^#o*x#o#p+r#p#q*x#q#r+r#r;'S*x;'S;=`,^<%lO*x_+wTS_OY+rZ]+r^;'S+r;'S;=`,W<%lO+r_,ZP;=`<%l+ro,aP;=`<%l*xj,kV%rQ&n`O!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tj-XT!xY&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tj-oV%lQ&n`O!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk.]V&n`&ZZOw%Twx.rx#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk.wV&n`Ow%Twx/^x#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk/eT&n`&]ZO#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk/{ThZ&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tc0cTgR&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk0yXVZ&n`Oz%Tz{1f{!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk1mVaR&n`O!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk2ZV%oZ&n`O!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tc2wTzR&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%To3_W%pZ&n`O!_%T!_!`-Q!`!a3w!a#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Td4OT&{S&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk4fX!fQ&n`O!O%T!O!P5R!P!Q%T!Q![6T![#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk5WV&n`O!O%T!O!P5m!P#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk5tT!rZ&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Ti6[a!hX&n`O!Q%T!Q![6T![!g%T!g!h7a!h!l%T!l!m9s!m#R%T#R#S6T#S#X%T#X#Y7a#Y#^%T#^#_9s#_#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Ti7fZ&n`O{%T{|8X|}%T}!O8X!O!Q%T!Q![8s![#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Ti8^V&n`O!Q%T!Q![8s![#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Ti8z]!hX&n`O!Q%T!Q![8s![!l%T!l!m9s!m#R%T#R#S8s#S#^%T#^#_9s#_#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Ti9zT!hX&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk:bX%qR&n`O!P%T!P!Q:}!Q!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tj;UV%sQ&n`O!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Ti;ro!hX&n`O!O%T!O!P=s!P!Q%T!Q![>_![!d%T!d!e?q!e!g%T!g!h7a!h!l%T!l!m9s!m!q%T!q!rA]!r!z%T!z!{Bq!{#R%T#R#S>_#S#U%T#U#V?q#V#X%T#X#Y7a#Y#^%T#^#_9s#_#c%T#c#dA]#d#l%T#l#mBq#m#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Ti=xV&n`O!Q%T!Q![6T![#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Ti>fc!hX&n`O!O%T!O!P=s!P!Q%T!Q![>_![!g%T!g!h7a!h!l%T!l!m9s!m#R%T#R#S>_#S#X%T#X#Y7a#Y#^%T#^#_9s#_#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Ti?vY&n`O!Q%T!Q!R@f!R!S@f!S#R%T#R#S@f#S#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Ti@mY!hX&n`O!Q%T!Q!R@f!R!S@f!S#R%T#R#S@f#S#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TiAbX&n`O!Q%T!Q!YA}!Y#R%T#R#SA}#S#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TiBUX!hX&n`O!Q%T!Q!YA}!Y#R%T#R#SA}#S#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TiBv]&n`O!Q%T!Q![Co![!c%T!c!iCo!i#R%T#R#SCo#S#T%T#T#ZCo#Z#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TiCv]!hX&n`O!Q%T!Q![Co![!c%T!c!iCo!i#R%T#R#SCo#S#T%T#T#ZCo#Z#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%ToDvV{_&n`O!_%T!_!`E]!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TcEdT%{R&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TkEzT#gZ&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TkFbXmR&n`O!^%T!^!_F}!_!`([!`!a([!a#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TjGUV%mQ&n`O!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TkGrV%zZ&n`O!_%T!_!`([!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TkH`WmR&n`O!_%T!_!`([!`!aHx!a#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TjIPV%nQ&n`O!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TkIoV_Q#}P&n`O!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%ToJ_]&n`&YS%uZO!Q%T!Q![JU![!c%T!c!}JU!}#R%T#R#SJU#S#T%T#T#oJU#p#q%T#r$g%T$g;'SJU;'S;=`KW<%lOJUoKZP;=`<%lJUoKge&n`&YS%uZOr%Trs)Ysw%Twx.Ux!Q%T!Q![JU![!c%T!c!tJU!t!uLx!u!}JU!}#R%T#R#SJU#S#T%T#T#fJU#f#gLx#g#oJU#p#q%T#r$g%T$g;'SJU;'S;=`KW<%lOJUoMRa&n`&YS%uZOr%TrsNWsw%Twx! vx!Q%T!Q![JU![!c%T!c!}JU!}#R%T#R#SJU#S#T%T#T#oJU#p#q%T#r$g%T$g;'SJU;'S;=`KW<%lOJUkN_V&n`&`ZOr%TrsNts#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%TkNyV&n`Or%Trs! `s#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk! gT&n`&bZO#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk! }V&n`&_ZOw%Twx!!dx#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!!iV&n`Ow%Twx!#Ox#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!#VT&n`&aZO#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%To!#oe&n`&YS%uZOr%Trs!%Qsw%Twx!&px!Q%T!Q![JU![!c%T!c!tJU!t!u!(`!u!}JU!}#R%T#R#SJU#S#T%T#T#fJU#f#g!(`#g#oJU#p#q%T#r$g%T$g;'SJU;'S;=`KW<%lOJUk!%XV&n`&dZOr%Trs!%ns#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!%sV&n`Or%Trs!&Ys#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!&aT&n`&fZO#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!&wV&n`&cZOw%Twx!'^x#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!'cV&n`Ow%Twx!'xx#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!(PT&n`&eZO#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%To!(ia&n`&YS%uZOr%Trs!)nsw%Twx!+^x!Q%T!Q![JU![!c%T!c!}JU!}#R%T#R#SJU#S#T%T#T#oJU#p#q%T#r$g%T$g;'SJU;'S;=`KW<%lOJUk!)uV&n`&hZOr%Trs!*[s#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!*aV&n`Or%Trs!*vs#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!*}T&n`&jZO#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!+eV&n`&gZOw%Twx!+zx#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!,PV&n`Ow%Twx!,fx#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tk!,mT&n`&iZO#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%To!-Vi&n`&YS%uZOr%TrsNWsw%Twx! vx!Q%T!Q![JU![!c%T!c!dJU!d!eLx!e!hJU!h!i!(`!i!}JU!}#R%T#R#SJU#S#T%T#T#UJU#U#VLx#V#YJU#Y#Z!(`#Z#oJU#p#q%T#r$g%T$g;'SJU;'S;=`KW<%lOJUo!.}a&n`&YS%uZOr%Trs)Ysw%Twx.Ux!Q%T!Q![JU![!c%T!c!}JU!}#R%T#R#SJU#S#T%T#T#oJU#p#q%T#r$g%T$g;'SJU;'S;=`KW<%lOJUk!0ZT!XZ&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tc!0qT!WR&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%Tj!1XV%kQ&n`O!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%T~!1sO!]~k!1zV%jR&n`O!_%T!_!`-Q!`#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%T~!2fO![~i!2mT%tX&n`O#o%T#p#q%T#r;'S%T;'S;=`%i<%lO%T",
  tokenizers: [legacyPrint, indentation, newlines, strings, 0, 1, 2, 3, 4],
  topRules: { "Script": [0, 5] },
  specialized: [{ term: 221, get: (value) => spec_identifier[value] || -1 }],
  tokenPrec: 7668
});

// node_modules/@codemirror/lang-python/dist/index.js
var cache = /* @__PURE__ */ new NodeWeakMap();
var ScopeNodes = /* @__PURE__ */ new Set([
  "Script",
  "Body",
  "FunctionDefinition",
  "ClassDefinition",
  "LambdaExpression",
  "ForStatement",
  "MatchClause"
]);
function defID(type) {
  return (node, def, outer) => {
    if (outer)
      return false;
    let id = node.node.getChild("VariableName");
    if (id)
      def(id, type);
    return true;
  };
}
var gatherCompletions = {
  FunctionDefinition: /* @__PURE__ */ defID("function"),
  ClassDefinition: /* @__PURE__ */ defID("class"),
  ForStatement(node, def, outer) {
    if (outer)
      for (let child = node.node.firstChild; child; child = child.nextSibling) {
        if (child.name == "VariableName")
          def(child, "variable");
        else if (child.name == "in")
          break;
      }
  },
  ImportStatement(_node, def) {
    var _a, _b;
    let { node } = _node;
    let isFrom = ((_a = node.firstChild) === null || _a === void 0 ? void 0 : _a.name) == "from";
    for (let ch = node.getChild("import"); ch; ch = ch.nextSibling) {
      if (ch.name == "VariableName" && ((_b = ch.nextSibling) === null || _b === void 0 ? void 0 : _b.name) != "as")
        def(ch, isFrom ? "variable" : "namespace");
    }
  },
  AssignStatement(node, def) {
    for (let child = node.node.firstChild; child; child = child.nextSibling) {
      if (child.name == "VariableName")
        def(child, "variable");
      else if (child.name == ":" || child.name == "AssignOp")
        break;
    }
  },
  ParamList(node, def) {
    for (let prev = null, child = node.node.firstChild; child; child = child.nextSibling) {
      if (child.name == "VariableName" && (!prev || !/\*|AssignOp/.test(prev.name)))
        def(child, "variable");
      prev = child;
    }
  },
  CapturePattern: /* @__PURE__ */ defID("variable"),
  AsPattern: /* @__PURE__ */ defID("variable"),
  __proto__: null
};
function getScope(doc, node) {
  let cached = cache.get(node);
  if (cached)
    return cached;
  let completions = [], top = true;
  function def(node2, type) {
    let name = doc.sliceString(node2.from, node2.to);
    completions.push({ label: name, type });
  }
  node.cursor(IterMode.IncludeAnonymous).iterate((node2) => {
    if (node2.name) {
      let gather = gatherCompletions[node2.name];
      if (gather && gather(node2, def, top) || !top && ScopeNodes.has(node2.name))
        return false;
      top = false;
    } else if (node2.to - node2.from > 8192) {
      for (let c of getScope(doc, node2.node))
        completions.push(c);
      return false;
    }
  });
  cache.set(node, completions);
  return completions;
}
var Identifier = /^[\w\xa1-\uffff][\w\d\xa1-\uffff]*$/;
var dontComplete = ["String", "FormatString", "Comment", "PropertyName"];
function localCompletionSource(context) {
  let inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (dontComplete.indexOf(inner.name) > -1)
    return null;
  let isWord = inner.name == "VariableName" || inner.to - inner.from < 20 && Identifier.test(context.state.sliceDoc(inner.from, inner.to));
  if (!isWord && !context.explicit)
    return null;
  let options = [];
  for (let pos = inner; pos; pos = pos.parent) {
    if (ScopeNodes.has(pos.name))
      options = options.concat(getScope(context.state.doc, pos));
  }
  return {
    options,
    from: isWord ? inner.from : context.pos,
    validFor: Identifier
  };
}
var globals = /* @__PURE__ */ [
  "__annotations__",
  "__builtins__",
  "__debug__",
  "__doc__",
  "__import__",
  "__name__",
  "__loader__",
  "__package__",
  "__spec__",
  "False",
  "None",
  "True"
].map((n) => ({ label: n, type: "constant" })).concat(/* @__PURE__ */ [
  "ArithmeticError",
  "AssertionError",
  "AttributeError",
  "BaseException",
  "BlockingIOError",
  "BrokenPipeError",
  "BufferError",
  "BytesWarning",
  "ChildProcessError",
  "ConnectionAbortedError",
  "ConnectionError",
  "ConnectionRefusedError",
  "ConnectionResetError",
  "DeprecationWarning",
  "EOFError",
  "Ellipsis",
  "EncodingWarning",
  "EnvironmentError",
  "Exception",
  "FileExistsError",
  "FileNotFoundError",
  "FloatingPointError",
  "FutureWarning",
  "GeneratorExit",
  "IOError",
  "ImportError",
  "ImportWarning",
  "IndentationError",
  "IndexError",
  "InterruptedError",
  "IsADirectoryError",
  "KeyError",
  "KeyboardInterrupt",
  "LookupError",
  "MemoryError",
  "ModuleNotFoundError",
  "NameError",
  "NotADirectoryError",
  "NotImplemented",
  "NotImplementedError",
  "OSError",
  "OverflowError",
  "PendingDeprecationWarning",
  "PermissionError",
  "ProcessLookupError",
  "RecursionError",
  "ReferenceError",
  "ResourceWarning",
  "RuntimeError",
  "RuntimeWarning",
  "StopAsyncIteration",
  "StopIteration",
  "SyntaxError",
  "SyntaxWarning",
  "SystemError",
  "SystemExit",
  "TabError",
  "TimeoutError",
  "TypeError",
  "UnboundLocalError",
  "UnicodeDecodeError",
  "UnicodeEncodeError",
  "UnicodeError",
  "UnicodeTranslateError",
  "UnicodeWarning",
  "UserWarning",
  "ValueError",
  "Warning",
  "ZeroDivisionError"
].map((n) => ({ label: n, type: "type" }))).concat(/* @__PURE__ */ [
  "bool",
  "bytearray",
  "bytes",
  "classmethod",
  "complex",
  "float",
  "frozenset",
  "int",
  "list",
  "map",
  "memoryview",
  "object",
  "range",
  "set",
  "staticmethod",
  "str",
  "super",
  "tuple",
  "type"
].map((n) => ({ label: n, type: "class" }))).concat(/* @__PURE__ */ [
  "abs",
  "aiter",
  "all",
  "anext",
  "any",
  "ascii",
  "bin",
  "breakpoint",
  "callable",
  "chr",
  "compile",
  "delattr",
  "dict",
  "dir",
  "divmod",
  "enumerate",
  "eval",
  "exec",
  "exit",
  "filter",
  "format",
  "getattr",
  "globals",
  "hasattr",
  "hash",
  "help",
  "hex",
  "id",
  "input",
  "isinstance",
  "issubclass",
  "iter",
  "len",
  "license",
  "locals",
  "max",
  "min",
  "next",
  "oct",
  "open",
  "ord",
  "pow",
  "print",
  "property",
  "quit",
  "repr",
  "reversed",
  "round",
  "setattr",
  "slice",
  "sorted",
  "sum",
  "vars",
  "zip"
].map((n) => ({ label: n, type: "function" })));
var snippets = [
  /* @__PURE__ */ snippetCompletion("def ${name}(${params}):\n	${}", {
    label: "def",
    detail: "function",
    type: "keyword"
  }),
  /* @__PURE__ */ snippetCompletion("for ${name} in ${collection}:\n	${}", {
    label: "for",
    detail: "loop",
    type: "keyword"
  }),
  /* @__PURE__ */ snippetCompletion("while ${}:\n	${}", {
    label: "while",
    detail: "loop",
    type: "keyword"
  }),
  /* @__PURE__ */ snippetCompletion("try:\n	${}\nexcept ${error}:\n	${}", {
    label: "try",
    detail: "/ except block",
    type: "keyword"
  }),
  /* @__PURE__ */ snippetCompletion("if ${}:\n	\n", {
    label: "if",
    detail: "block",
    type: "keyword"
  }),
  /* @__PURE__ */ snippetCompletion("if ${}:\n	${}\nelse:\n	${}", {
    label: "if",
    detail: "/ else block",
    type: "keyword"
  }),
  /* @__PURE__ */ snippetCompletion("class ${name}:\n	def __init__(self, ${params}):\n			${}", {
    label: "class",
    detail: "definition",
    type: "keyword"
  }),
  /* @__PURE__ */ snippetCompletion("import ${module}", {
    label: "import",
    detail: "statement",
    type: "keyword"
  }),
  /* @__PURE__ */ snippetCompletion("from ${module} import ${names}", {
    label: "from",
    detail: "import",
    type: "keyword"
  })
];
var globalCompletion = /* @__PURE__ */ ifNotIn(dontComplete, /* @__PURE__ */ completeFromList(/* @__PURE__ */ globals.concat(snippets)));
function innerBody(context) {
  let { node, pos } = context;
  let lineIndent = context.lineIndent(pos, -1);
  let found = null;
  for (; ; ) {
    let before = node.childBefore(pos);
    if (!before) {
      break;
    } else if (before.name == "Comment") {
      pos = before.from;
    } else if (before.name == "Body" || before.name == "MatchBody") {
      if (context.baseIndentFor(before) + context.unit <= lineIndent)
        found = before;
      node = before;
    } else if (before.name == "MatchClause") {
      node = before;
    } else if (before.type.is("Statement")) {
      node = before;
    } else {
      break;
    }
  }
  return found;
}
function indentBody(context, node) {
  let base = context.baseIndentFor(node);
  let line = context.lineAt(context.pos, -1), to = line.from + line.text.length;
  if (/^\s*($|#)/.test(line.text) && context.node.to < to + 100 && !/\S/.test(context.state.sliceDoc(to, context.node.to)) && context.lineIndent(context.pos, -1) <= base)
    return null;
  if (/^\s*(else:|elif |except |finally:|case\s+[^=:]+:)/.test(context.textAfter) && context.lineIndent(context.pos, -1) > base)
    return null;
  return base + context.unit;
}
var pythonLanguage = /* @__PURE__ */ LRLanguage.define({
  name: "python",
  parser: /* @__PURE__ */ parser.configure({
    props: [
      /* @__PURE__ */ indentNodeProp.add({
        Body: (context) => {
          var _a;
          let body = /^\s*(#|$)/.test(context.textAfter) && innerBody(context) || context.node;
          return (_a = indentBody(context, body)) !== null && _a !== void 0 ? _a : context.continue();
        },
        MatchBody: (context) => {
          var _a;
          let inner = innerBody(context);
          return (_a = indentBody(context, inner || context.node)) !== null && _a !== void 0 ? _a : context.continue();
        },
        IfStatement: (cx) => /^\s*(else:|elif )/.test(cx.textAfter) ? cx.baseIndent : cx.continue(),
        "ForStatement WhileStatement": (cx) => /^\s*else:/.test(cx.textAfter) ? cx.baseIndent : cx.continue(),
        TryStatement: (cx) => /^\s*(except[ :]|finally:|else:)/.test(cx.textAfter) ? cx.baseIndent : cx.continue(),
        MatchStatement: (cx) => {
          if (/^\s*case /.test(cx.textAfter))
            return cx.baseIndent + cx.unit;
          return cx.continue();
        },
        "TupleExpression ComprehensionExpression ParamList ArgList ParenthesizedExpression": /* @__PURE__ */ delimitedIndent({ closing: ")" }),
        "DictionaryExpression DictionaryComprehensionExpression SetExpression SetComprehensionExpression": /* @__PURE__ */ delimitedIndent({ closing: "}" }),
        "ArrayExpression ArrayComprehensionExpression": /* @__PURE__ */ delimitedIndent({ closing: "]" }),
        MemberExpression: (cx) => cx.baseIndent + cx.unit,
        "String FormatString": () => null,
        Script: (context) => {
          var _a;
          let inner = innerBody(context);
          return (_a = inner && indentBody(context, inner)) !== null && _a !== void 0 ? _a : context.continue();
        }
      }),
      /* @__PURE__ */ foldNodeProp.add({
        "ArrayExpression DictionaryExpression SetExpression TupleExpression": foldInside,
        Body: (node, state) => ({ from: node.from + 1, to: node.to - (node.to == state.doc.length ? 0 : 1) }),
        "String FormatString": (node, state) => ({ from: state.doc.lineAt(node.from).to, to: node.to })
      })
    ]
  }),
  languageData: {
    closeBrackets: {
      brackets: ["(", "[", "{", "'", '"', "'''", '"""'],
      stringPrefixes: [
        "f",
        "fr",
        "rf",
        "r",
        "u",
        "b",
        "br",
        "rb",
        "F",
        "FR",
        "RF",
        "R",
        "U",
        "B",
        "BR",
        "RB"
      ]
    },
    commentTokens: { line: "#" },
    // Indent logic logic are triggered upon below input patterns
    indentOnInput: /^\s*([\}\]\)]|else:|elif |except |finally:|case\s+[^:]*:?)$/
  }
});
function python() {
  return new LanguageSupport(pythonLanguage, [
    pythonLanguage.data.of({ autocomplete: localCompletionSource }),
    pythonLanguage.data.of({ autocomplete: globalCompletion })
  ]);
}

// node_modules/@lezer/json/dist/index.js
var jsonHighlighting = styleTags({
  String: tags.string,
  Number: tags.number,
  "True False": tags.bool,
  PropertyName: tags.propertyName,
  Null: tags.null,
  ", :": tags.separator,
  "[ ]": tags.squareBracket,
  "{ }": tags.brace
});
var parser2 = LRParser.deserialize({
  version: 14,
  states: "$bOVQPOOOOQO'#Cb'#CbOnQPO'#CeOvQPO'#ClOOQO'#Cr'#CrQOQPOOOOQO'#Cg'#CgO}QPO'#CfO!SQPO'#CtOOQO,59P,59PO![QPO,59PO!aQPO'#CuOOQO,59W,59WO!iQPO,59WOVQPO,59QOqQPO'#CmO!nQPO,59`OOQO1G.k1G.kOVQPO'#CnO!vQPO,59aOOQO1G.r1G.rOOQO1G.l1G.lOOQO,59X,59XOOQO-E6k-E6kOOQO,59Y,59YOOQO-E6l-E6l",
  stateData: "#O~OeOS~OQSORSOSSOTSOWQO_ROgPO~OVXOgUO~O^[O~PVO[^O~O]_OVhX~OVaO~O]bO^iX~O^dO~O]_OVha~O]bO^ia~O",
  goto: "!kjPPPPPPkPPkqwPPPPk{!RPPP!XP!e!hXSOR^bQWQRf_TVQ_Q`WRg`QcZRicQTOQZRQe^RhbRYQR]R",
  nodeNames: "\u26A0 JsonText True False Null Number String } { Object Property PropertyName : , ] [ Array",
  maxTerm: 25,
  nodeProps: [
    ["isolate", -2, 6, 11, ""],
    ["openedBy", 7, "{", 14, "["],
    ["closedBy", 8, "}", 15, "]"]
  ],
  propSources: [jsonHighlighting],
  skippedNodes: [0],
  repeatNodeCount: 2,
  tokenData: "(|~RaXY!WYZ!W]^!Wpq!Wrs!]|}$u}!O$z!Q!R%T!R![&c![!]&t!}#O&y#P#Q'O#Y#Z'T#b#c'r#h#i(Z#o#p(r#q#r(w~!]Oe~~!`Wpq!]qr!]rs!xs#O!]#O#P!}#P;'S!];'S;=`$o<%lO!]~!}Og~~#QXrs!]!P!Q!]#O#P!]#U#V!]#Y#Z!]#b#c!]#f#g!]#h#i!]#i#j#m~#pR!Q![#y!c!i#y#T#Z#y~#|R!Q![$V!c!i$V#T#Z$V~$YR!Q![$c!c!i$c#T#Z$c~$fR!Q![!]!c!i!]#T#Z!]~$rP;=`<%l!]~$zO]~~$}Q!Q!R%T!R![&c~%YRT~!O!P%c!g!h%w#X#Y%w~%fP!Q![%i~%nRT~!Q![%i!g!h%w#X#Y%w~%zR{|&T}!O&T!Q![&Z~&WP!Q![&Z~&`PT~!Q![&Z~&hST~!O!P%c!Q![&c!g!h%w#X#Y%w~&yO[~~'OO_~~'TO^~~'WP#T#U'Z~'^P#`#a'a~'dP#g#h'g~'jP#X#Y'm~'rOR~~'uP#i#j'x~'{P#`#a(O~(RP#`#a(U~(ZOS~~(^P#f#g(a~(dP#i#j(g~(jP#X#Y(m~(rOQ~~(wOW~~(|OV~",
  tokenizers: [0],
  topRules: { "JsonText": [0, 1] },
  tokenPrec: 0
});

// node_modules/@codemirror/lang-json/dist/index.js
var jsonLanguage = /* @__PURE__ */ LRLanguage.define({
  name: "json",
  parser: /* @__PURE__ */ parser2.configure({
    props: [
      /* @__PURE__ */ indentNodeProp.add({
        Object: /* @__PURE__ */ continuedIndent({ except: /^\s*\}/ }),
        Array: /* @__PURE__ */ continuedIndent({ except: /^\s*\]/ })
      }),
      /* @__PURE__ */ foldNodeProp.add({
        "Object Array": foldInside
      })
    ]
  }),
  languageData: {
    closeBrackets: { brackets: ["[", "{", '"'] },
    indentOnInput: /^\s*[\}\]]$/
  }
});
function json() {
  return new LanguageSupport(jsonLanguage);
}

// node_modules/@codemirror/theme-one-dark/dist/index.js
var chalky = "#e5c07b";
var coral = "#e06c75";
var cyan = "#56b6c2";
var invalid = "#ffffff";
var ivory = "#abb2bf";
var stone = "#7d8799";
var malibu = "#61afef";
var sage = "#98c379";
var whiskey = "#d19a66";
var violet = "#c678dd";
var darkBackground = "#21252b";
var highlightBackground = "#2c313a";
var background = "#282c34";
var tooltipBackground = "#353a42";
var selection = "#3E4451";
var cursor = "#528bff";
var oneDarkTheme = /* @__PURE__ */ EditorView.theme({
  "&": {
    color: ivory,
    backgroundColor: background
  },
  ".cm-content": {
    caretColor: cursor
  },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: cursor },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": { backgroundColor: selection },
  ".cm-panels": { backgroundColor: darkBackground, color: ivory },
  ".cm-panels.cm-panels-top": { borderBottom: "2px solid black" },
  ".cm-panels.cm-panels-bottom": { borderTop: "2px solid black" },
  ".cm-searchMatch": {
    backgroundColor: "#72a1ff59",
    outline: "1px solid #457dff"
  },
  ".cm-searchMatch.cm-searchMatch-selected": {
    backgroundColor: "#6199ff2f"
  },
  ".cm-activeLine": { backgroundColor: "#6699ff0b" },
  ".cm-selectionMatch": { backgroundColor: "#aafe661a" },
  "&.cm-focused .cm-matchingBracket, &.cm-focused .cm-nonmatchingBracket": {
    backgroundColor: "#bad0f847"
  },
  ".cm-gutters": {
    backgroundColor: background,
    color: stone,
    border: "none"
  },
  ".cm-activeLineGutter": {
    backgroundColor: highlightBackground
  },
  ".cm-foldPlaceholder": {
    backgroundColor: "transparent",
    border: "none",
    color: "#ddd"
  },
  ".cm-tooltip": {
    border: "none",
    backgroundColor: tooltipBackground
  },
  ".cm-tooltip .cm-tooltip-arrow:before": {
    borderTopColor: "transparent",
    borderBottomColor: "transparent"
  },
  ".cm-tooltip .cm-tooltip-arrow:after": {
    borderTopColor: tooltipBackground,
    borderBottomColor: tooltipBackground
  },
  ".cm-tooltip-autocomplete": {
    "& > ul > li[aria-selected]": {
      backgroundColor: highlightBackground,
      color: ivory
    }
  }
}, { dark: true });
var oneDarkHighlightStyle = /* @__PURE__ */ HighlightStyle.define([
  {
    tag: tags.keyword,
    color: violet
  },
  {
    tag: [tags.name, tags.deleted, tags.character, tags.propertyName, tags.macroName],
    color: coral
  },
  {
    tag: [/* @__PURE__ */ tags.function(tags.variableName), tags.labelName],
    color: malibu
  },
  {
    tag: [tags.color, /* @__PURE__ */ tags.constant(tags.name), /* @__PURE__ */ tags.standard(tags.name)],
    color: whiskey
  },
  {
    tag: [/* @__PURE__ */ tags.definition(tags.name), tags.separator],
    color: ivory
  },
  {
    tag: [tags.typeName, tags.className, tags.number, tags.changed, tags.annotation, tags.modifier, tags.self, tags.namespace],
    color: chalky
  },
  {
    tag: [tags.operator, tags.operatorKeyword, tags.url, tags.escape, tags.regexp, tags.link, /* @__PURE__ */ tags.special(tags.string)],
    color: cyan
  },
  {
    tag: [tags.meta, tags.comment],
    color: stone
  },
  {
    tag: tags.strong,
    fontWeight: "bold"
  },
  {
    tag: tags.emphasis,
    fontStyle: "italic"
  },
  {
    tag: tags.strikethrough,
    textDecoration: "line-through"
  },
  {
    tag: tags.link,
    color: stone,
    textDecoration: "underline"
  },
  {
    tag: tags.heading,
    fontWeight: "bold",
    color: coral
  },
  {
    tag: [tags.atom, tags.bool, /* @__PURE__ */ tags.special(tags.variableName)],
    color: whiskey
  },
  {
    tag: [tags.processingInstruction, tags.string, tags.inserted],
    color: sage
  },
  {
    tag: tags.invalid,
    color: invalid
  }
]);
var oneDark = [oneDarkTheme, /* @__PURE__ */ syntaxHighlighting(oneDarkHighlightStyle)];

// web/src/behavior.js
var BEHAVIOR = {
  systemPrompt: "You are the coding assistant inside GhostIDE, an offline editor. Answer concisely and prefer working code.",
  chat: { maxTokens: 1024 },
  infill: { prefixChars: 3e3, suffixChars: 1500, maxLines: 3 },
  context: { fileChars: 6e3, sliceBudget: 6e3 }
};

// web/src/main.js
var $ = (id) => document.getElementById(id);
var ghostTheme = EditorView.theme({
  "&": { backgroundColor: "#0d0e13", color: "#e8eaf0" },
  ".cm-content": { caretColor: "#bb9af7" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#bb9af7" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { backgroundColor: "rgba(103, 22, 243, 0.30)" },
  ".cm-activeLine": { backgroundColor: "rgba(255, 255, 255, 0.045)" },
  ".cm-gutters": {
    backgroundColor: "#0d0e13",
    color: "#71768a",
    borderRight: "1px solid #20222c"
  },
  ".cm-activeLineGutter": {
    backgroundColor: "rgba(255, 255, 255, 0.045)",
    color: "#ccd2e0"
  },
  ".cm-foldPlaceholder": {
    backgroundColor: "#23252f",
    color: "#a3a8ba",
    border: "1px solid #2c2f3b"
  }
}, { dark: true });
var ghostHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: "#bb9af7" },
  {
    tag: [tags.name, tags.deleted, tags.character, tags.macroName],
    color: "#e8eaf0"
  },
  {
    tag: [tags.function(tags.variableName), tags.labelName],
    color: "#7aa2f7"
  },
  {
    tag: [tags.color, tags.constant(tags.name), tags.standard(tags.name)],
    color: "#f0b269"
  },
  { tag: [tags.definition(tags.name), tags.separator], color: "#a3a8ba" },
  {
    tag: [
      tags.typeName,
      tags.className,
      tags.number,
      tags.changed,
      tags.annotation,
      tags.modifier,
      tags.self,
      tags.namespace
    ],
    color: "#e0af68"
  },
  { tag: [
    tags.operator,
    tags.operatorKeyword,
    tags.url,
    tags.escape,
    tags.regexp,
    tags.special(tags.string)
  ], color: "#7ee0d2" },
  {
    tag: [tags.meta, tags.comment],
    color: "#71768a",
    fontStyle: "italic"
  },
  { tag: tags.strong, fontWeight: "bold" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.link, color: "#7ee0d2", textDecoration: "underline" },
  { tag: tags.heading, fontWeight: "bold", color: "#bb9af7" },
  {
    tag: [tags.atom, tags.bool, tags.special(tags.variableName)],
    color: "#f0b269"
  },
  {
    tag: [tags.processingInstruction, tags.string, tags.inserted],
    color: "#9ece6a"
  },
  { tag: tags.invalid, color: "#ff7a72" },
  { tag: tags.propertyName, color: "#8ab8ff" },
  { tag: tags.tagName, color: "#7aa2f7" },
  { tag: tags.attributeName, color: "#7ee0d2" },
  { tag: tags.attributeValue, color: "#9ece6a" }
]);
var setGhost = StateEffect.define();
var GhostWidget = class extends WidgetType {
  constructor(text, onTap) {
    super();
    this.text = text;
    this.onTap = onTap;
  }
  toDOM() {
    const s = document.createElement("span");
    s.className = "ghost-text";
    s.textContent = this.text;
    s.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.onTap) this.onTap();
    });
    return s;
  }
  ignoreEvent() {
    return false;
  }
};
var ghostField = StateField.define({
  create() {
    return Decoration.none;
  },
  update(deco, tr) {
    for (const e of tr.effects) {
      if (e.is(setGhost)) {
        if (!e.value) return Decoration.none;
        const w = Decoration.widget({
          widget: new GhostWidget(e.value.text, e.value.onTap),
          side: 1
        });
        return Decoration.set([w.range(e.value.from)]);
      }
    }
    return tr.docChanged ? Decoration.none : deco.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f)
});
var ghost = null;
var accepting = false;
function showGhost(view2, from, text) {
  ghost = { from, text };
  view2.dispatch({ effects: setGhost.of({
    from,
    text,
    onTap: () => acceptGhost(view2)
  }) });
  $("acceptChip").classList.remove("hidden");
  $("autocompleteState").textContent = "autocomplete: suggestion ready - tap it or press Tab";
}
function clearGhost(view2) {
  $("acceptChip").classList.add("hidden");
  if (!ghost) return;
  ghost = null;
  view2.dispatch({ effects: setGhost.of(null) });
}
var settings = Object.assign(
  {
    temperature: 0.3,
    autocomplete: true,
    infillTokens: 48,
    formatOnSave: false,
    ctxMode: "file",
    wrap: false,
    shortAnswers: false,
    fontSize: "14px",
    infillDelay: 750,
    repoMap: false,
    testOnSave: false,
    autosave: "off",
    trimOnSave: false,
    indent: 2,
    whitespace: false,
    lang: "en",
    textSize: "normal",
    oneHand: false,
    chatStyle: "balanced",
    chatLength: "normal",
    customInstr: "",
    historyTurns: 0,
    sendKey: "enter",
    timestamps: false,
    compactChat: false,
    reduceMotion: false,
    fontFamily: "default",
    customTokens: 1024,
    lineHeight: "1.45",
    ligatures: true,
    lineNumbers: true,
    activeLine: true,
    chatFs: "13",
    chatWidth: "360",
    chatDock: "dock",
    accent: "green",
    notifySound: "soft",
    autoScroll: true,
    density: false,
    chatFont: "default",
    bubbles: false,
    wrapChat: false,
    roleLabels: true,
    sliceBudget: 6e3,
    attachSelection: true,
    attachDiff: false,
    agentRepairRounds: 3,
    agentMaxSteps: 50,
    agentStepsChosen: false,
    lsp: true
  },
  JSON.parse(localStorage.getItem("ghostide-settings") || "{}")
);
function autosaveMode(v) {
  if (typeof v === "boolean") return v ? "delay" : "off";
  return v === "delay" ? "delay" : "off";
}
try {
  window.__ghostAutosave = { autosaveMode };
} catch (e) {
}
settings.autosave = autosaveMode(settings.autosave);
function saveSettings() {
  settings.autosave = autosaveMode(settings.autosave);
  localStorage.setItem("ghostide-settings", JSON.stringify(settings));
}
var breakpoints = /* @__PURE__ */ new Map();
try {
  const saved = JSON.parse(
    localStorage.getItem("ghostide-breakpoints") || "{}"
  );
  for (const k of Object.keys(saved))
    breakpoints.set(k, new Set(saved[k]));
} catch (e) {
}
function saveBreakpoints() {
  try {
    const o = {};
    for (const [k, v] of breakpoints) o[k] = [...v];
    localStorage.setItem(
      "ghostide-breakpoints",
      JSON.stringify(o)
    );
  } catch (e) {
  }
}
var bpBump = StateEffect.define();
var bpVersion = StateField.define({
  create: () => 0,
  update: (v, tr) => tr.effects.some((e) => e.is(bpBump)) ? v + 1 : v
});
var BpMarker = class extends GutterMarker {
  toDOM() {
    const s = document.createElement("span");
    s.className = "bpDot";
    s.textContent = "\u25CF";
    s.setAttribute("aria-hidden", "true");
    return s;
  }
};
var bpMarker = new BpMarker();
function toggleBreakpoint(line) {
  if (!currentFile) return;
  let set = breakpoints.get(currentFile);
  if (!set) {
    set = /* @__PURE__ */ new Set();
    breakpoints.set(currentFile, set);
  }
  if (set.has(line)) set.delete(line);
  else set.add(line);
  saveBreakpoints();
  view.dispatch({ effects: bpBump.of(null) });
}
var bpGutter = gutter({
  class: "cm-bp-gutter",
  markers: (v) => {
    void v.state.field(bpVersion, false);
    const set = breakpoints.get(currentFile);
    if (!set || !set.size) return RangeSet.empty;
    const marks = [];
    for (const ln of set) {
      if (ln >= 1 && ln <= v.state.doc.lines)
        marks.push(bpMarker.range(v.state.doc.line(ln).from));
    }
    marks.sort((a, b) => a.from - b.from);
    return RangeSet.of(marks);
  },
  domEventHandlers: {
    mousedown: (v, line, event) => {
      toggleBreakpoint(v.state.doc.lineAt(line.from).number);
      return true;
    }
  }
});
var langComp = new Compartment();
var LAZY_LANG_LOADERS = {
  markdown: () => import("./chunks/markdown-FHAB7ZHT.js"),
  sql: () => import("./chunks/sql-ZZHF4HQP.js"),
  rust: () => import("./chunks/rust-JGJNA4HI.js"),
  go: () => import("./chunks/go-YUTZEJXO.js")
};
var lazyLangState = {
  cache: {},
  /* pack name -> LanguageSupport */
  pending: {},
  /* pack name -> Promise<boolean> */
  errors: {},
  /* pack name -> last error message */
  loaders: LAZY_LANG_LOADERS
};
function lazyPackNameFor(path) {
  if (/\.md$/i.test(path || "")) return "markdown";
  if (/\.sql$/i.test(path || "")) return "sql";
  if (/\.rs$/i.test(path || "")) return "rust";
  if (/\.go$/i.test(path || "")) return "go";
  return null;
}
function lazyLangExt(name) {
  return lazyLangState.cache[name] || [];
}
function lazyLangNote(msg) {
  try {
    const el = document.getElementById("saveState");
    if (el) el.textContent = msg;
  } catch (e) {
  }
}
function lazyLangError(name, err) {
  lazyLangState.errors[name] = String(
    err && err.message || err || "load failed"
  );
  lazyLangNote("\u26A0 " + name + " highlighting failed to load - the file still opens, and the next open retries.");
}
function applyLazyLang(name) {
  try {
    if (typeof currentFile !== "undefined" && currentFile && lazyPackNameFor(currentFile) === name && typeof view !== "undefined" && view) {
      view.dispatch({ effects: langComp.reconfigure(
        langFor(currentFile)
      ) });
    }
  } catch (e) {
  }
  try {
    if (typeof splitFile !== "undefined" && splitFile && lazyPackNameFor(splitFile) === name && typeof splitView !== "undefined" && splitView) {
      splitView.dispatch({ effects: langComp.reconfigure(
        langFor(splitFile)
      ) });
    }
  } catch (e) {
  }
}
async function ensureLazyLang(path) {
  const name = lazyPackNameFor(path || "");
  if (!name) return true;
  if (lazyLangState.cache[name]) return true;
  if (!lazyLangState.pending[name]) {
    lazyLangState.pending[name] = lazyLangState.loaders[name]().then((mod) => {
      lazyLangState.cache[name] = mod.create();
      delete lazyLangState.pending[name];
      delete lazyLangState.errors[name];
      applyLazyLang(name);
      return true;
    }).catch((err) => {
      delete lazyLangState.pending[name];
      lazyLangError(name, err);
      return false;
    });
  }
  return lazyLangState.pending[name];
}
try {
  window.__ghostLazyLang = {
    state: lazyLangState,
    nameFor: lazyPackNameFor,
    ensure: ensureLazyLang,
    loaded: (n) => !!lazyLangState.cache[n],
    ext: lazyLangExt
  };
} catch (e) {
}
function langFor(path) {
  if (/\.tsx?$/.test(path)) return javascript({ typescript: true });
  if (/\.jsx?$/.test(path)) return javascript({ jsx: true });
  if (/\.py$/.test(path)) return python();
  if (/\.html?$/.test(path)) return html();
  if (/\.css$/.test(path)) return css();
  if (/\.json$/.test(path)) return json();
  if (/\.md$/.test(path)) return lazyLangExt("markdown");
  if (/\.sql$/.test(path)) return lazyLangExt("sql");
  if (/\.rs$/.test(path)) return lazyLangExt("rust");
  if (/\.go$/.test(path)) return lazyLangExt("go");
  return null;
}
function fileIcon(path) {
  const ext = (path.split(".").pop() || "").toLowerCase();
  return {
    py: "\u{1F40D}",
    js: "\u{1F7E8}",
    mjs: "\u{1F7E8}",
    ts: "\u{1F7E6}",
    tsx: "\u{1F7E6}",
    jsx: "\u{1F7E8}",
    html: "\u{1F310}",
    htm: "\u{1F310}",
    css: "\u{1F3A8}",
    json: "\u{1F9FE}",
    md: "\u{1F4DD}",
    sql: "\u{1F5C4}\uFE0F",
    rs: "\u{1F980}",
    go: "\u{1F439}",
    sh: "\u2328\uFE0F"
  }[ext] || "\u{1F4C4}";
}
var currentFile = null;
var dirty = false;
var modelUp = false;
var LARGE_FILE_THRESHOLD = 2e5;
function isLargeFileSize(n) {
  return typeof n === "number" && n >= LARGE_FILE_THRESHOLD;
}
function diagnosticsAllowedForLength(n, diagSetting) {
  return diagSetting !== false && !isLargeFileSize(n);
}
function lspAllowedForLength(n) {
  return !isLargeFileSize(n);
}
function infillAllowedForLength(n) {
  return !isLargeFileSize(n);
}
try {
  window.__ghostLargeFile = {
    LARGE_FILE_THRESHOLD,
    isLargeFileSize,
    diagnosticsAllowedForLength,
    lspAllowedForLength,
    infillAllowedForLength
  };
} catch (e) {
}
var UX_PHONE_MAX_WIDTH = 900;
var UX_KEYBOARD_MIN_DROP = 80;
function uxIsPhoneWidth(w) {
  return typeof w === "number" && w <= UX_PHONE_MAX_WIDTH;
}
function uxKeyboardDrop(prevH, nowH) {
  if (typeof prevH !== "number" || typeof nowH !== "number")
    return 0;
  return Math.max(0, prevH - nowH);
}
function uxKeyboardOpened(prevH, nowH) {
  return uxKeyboardDrop(prevH, nowH) >= UX_KEYBOARD_MIN_DROP;
}
function uxScrollMarginsFor(w) {
  return uxIsPhoneWidth(w) ? { bottom: 88, top: 16 } : null;
}
try {
  window.__ghostUxPass = {
    UX_PHONE_MAX_WIDTH,
    UX_KEYBOARD_MIN_DROP,
    uxIsPhoneWidth,
    uxKeyboardDrop,
    uxKeyboardOpened,
    uxScrollMarginsFor
  };
} catch (e) {
}
var KEYMAP = [
  /* Handled by the v3.43 dispatcher (glue below). */
  {
    id: "runFile",
    action: "runFile",
    keys: "F5",
    what: "Run the current file",
    match: { key: "F5" }
  },
  {
    id: "runTests",
    action: "runTests",
    keys: "Shift + F5",
    what: "Run tests",
    match: { key: "F5", shift: true }
  },
  {
    id: "findProject",
    action: "findProject",
    keys: "Ctrl/\u2318 + Shift + F",
    what: "Find in project",
    match: { key: "f", mod: true, shift: true }
  },
  {
    id: "terminalToggle",
    action: "terminalToggle",
    keys: "Ctrl/\u2318 + `",
    what: "Toggle the terminal",
    match: { key: "`", mod: true }
  },
  {
    id: "filesToggle",
    action: "filesToggle",
    keys: "Ctrl/\u2318 + B",
    what: "Show / hide the file tree",
    match: { key: "b", mod: true }
  },
  {
    id: "gitToggle",
    action: "gitToggle",
    keys: "Ctrl/\u2318 + Shift + G",
    what: "Show / hide Git",
    match: { key: "g", mod: true, shift: true }
  },
  {
    id: "chatToggle",
    action: "chatToggle",
    keys: "Ctrl/\u2318 + J",
    what: "Show / hide chat",
    match: { key: "j", mod: true }
  },
  {
    id: "formatDoc",
    action: "formatDoc",
    keys: "Shift + Alt + F",
    what: "Format document",
    match: { key: "f", shift: true, alt: true }
  },
  {
    id: "closeTab",
    action: "closeTab",
    keys: "Ctrl/\u2318 + W",
    what: "Close the current tab (editor or plain focus only - never while typing in a field)",
    match: { key: "w", mod: true }
  },
  {
    id: "reopenTab",
    action: "reopenTab",
    keys: "Ctrl/\u2318 + Shift + T",
    what: "Reopen the last closed tab",
    match: { key: "t", mod: true, shift: true }
  },
  {
    id: "nextTab",
    action: "nextTab",
    keys: "Ctrl/\u2318 + Tab",
    what: "Next tab",
    allowEditable: true,
    match: { key: "Tab", mod: true }
  },
  {
    id: "prevTab",
    action: "prevTab",
    keys: "Ctrl/\u2318 + Shift + Tab",
    what: "Previous tab",
    allowEditable: true,
    match: { key: "Tab", mod: true, shift: true }
  },
  {
    id: "nextTabPg",
    action: "nextTab",
    keys: "Ctrl/\u2318 + PageDown",
    what: "Next tab",
    allowEditable: true,
    match: { key: "PageDown", mod: true }
  },
  {
    id: "prevTabPg",
    action: "prevTab",
    keys: "Ctrl/\u2318 + PageUp",
    what: "Previous tab",
    allowEditable: true,
    match: { key: "PageUp", mod: true }
  },
  {
    id: "tabByIndex",
    action: "tabByIndex",
    keys: "Ctrl/\u2318 + 1\u20269",
    what: "Go to tab 1-9",
    allowEditable: true,
    match: { key: "", mod: true, digit: true }
  },
  {
    id: "focusCycle",
    action: "focusCycle",
    keys: "F6",
    what: "Move focus: editor \u2192 chat \u2192 terminal (the way out of the editor - Tab itself always indents)",
    allowEditable: true,
    match: { key: "F6" }
  },
  /* Owned by the CodeMirror keymaps in
     baseExtensions / splitExtensions. */
  {
    id: "saveFile",
    keys: "Ctrl/\u2318 + S",
    what: "Save (in the editor)",
    via: "editor",
    code: '"Mod-s"'
  },
  {
    id: "tabIndent",
    keys: "Tab",
    what: "Indent - or accept the Ghost suggestion when one is shown; focus never leaves the editor",
    via: "editor",
    code: "indentWithTab"
  },
  {
    id: "tabOutdent",
    keys: "Shift + Tab",
    what: "Outdent",
    via: "editor",
    code: "indentWithTab"
  },
  {
    id: "commentToggle",
    keys: "Ctrl/\u2318 + /",
    what: "Toggle comment",
    via: "editor",
    code: '"Mod-/"'
  },
  {
    id: "moveLine",
    keys: "Alt + \u2191 / \u2193",
    what: "Move line up / down",
    via: "editor",
    code: '"Alt-ArrowUp"'
  },
  {
    id: "copyLineDown",
    keys: "Shift + Alt + \u2193",
    what: "Copy line down",
    via: "editor",
    code: '"Shift-Alt-ArrowDown"'
  },
  {
    id: "deleteLine",
    keys: "Ctrl/\u2318 + Shift + K",
    what: "Delete line",
    via: "editor",
    code: '"Mod-Shift-k"'
  },
  {
    id: "nextOccurrence",
    keys: "Ctrl/\u2318 + D",
    what: "Select next occurrence",
    via: "editor",
    code: '"Mod-d"'
  },
  {
    id: "allOccurrences",
    keys: "Ctrl/\u2318 + Shift + D",
    what: "Select all occurrences",
    via: "editor",
    code: '"Mod-Shift-d"'
  },
  {
    id: "addCursor",
    keys: "Ctrl/\u2318 + Alt + \u2191 / \u2193",
    what: "Add cursor above / below",
    via: "editor",
    code: '"Mod-Alt-ArrowUp"'
  },
  {
    id: "foldKeys",
    keys: "Ctrl/\u2318 + Shift + [ / ]",
    what: "Fold / unfold block",
    via: "editor",
    code: "foldKeymap"
  },
  {
    id: "gotoDef",
    keys: "F12",
    what: "Go to definition (LSP, not in Large File Mode)",
    via: "editor",
    code: '"F12"'
  },
  {
    id: "editorFind",
    keys: "Ctrl/\u2318 + F",
    what: "Find in this file (editor search)",
    via: "codemirror",
    code: "basicSetup"
  },
  {
    id: "editorUndo",
    keys: "Ctrl/\u2318 + Z / Shift + Z",
    what: "Undo / redo (editor)",
    via: "codemirror",
    code: "basicSetup"
  },
  /* Owned by the older document listeners. */
  {
    id: "quickOpen",
    keys: "Ctrl/\u2318 + K",
    what: "Quick open file",
    via: "legacy",
    code: 'openQuick("open")'
  },
  {
    id: "palette",
    keys: "Ctrl/\u2318 + Shift + P",
    what: "Command palette",
    via: "legacy",
    code: 'openQuick("command")'
  },
  {
    id: "symbolSearch",
    keys: "Ctrl/\u2318 + Shift + O",
    what: "Go to symbol in this file",
    via: "legacy",
    code: "openSymbols()"
  },
  {
    id: "jumpChat",
    keys: "Ctrl + .",
    what: "Jump to the chat box",
    via: "legacy",
    code: '$("chatText").focus()'
  },
  {
    id: "chatOpts",
    keys: "Ctrl + /",
    what: "Chat options (outside the editor)",
    via: "legacy",
    code: '$("chatOptsBtn").click()'
  },
  {
    id: "clearChat",
    keys: "Ctrl + L",
    what: "Clear this chat (asks first, outside the editor)",
    via: "legacy",
    code: '$("clearChatBtn").click()'
  },
  {
    id: "sessionStep",
    keys: "Ctrl + Shift + \u2191 / \u2193",
    what: "Previous / next chat",
    via: "legacy",
    code: "stepSession"
  },
  {
    id: "chatSend",
    keys: "Enter (in chat)",
    what: "Send the message (Shift+Enter for a newline; Settings can require Ctrl+Enter)",
    via: "legacy",
    code: '$("chatText").addEventListener("keydown"'
  },
  {
    id: "panelNote",
    keys: "\u2014",
    what: "This panel: Tools \u2192 Keyboard shortcuts, the \u2328 chip that appears when a hardware keyboard pairs, or the command palette",
    via: "note"
  }
];
function kbdEventFacts(e) {
  if (!e) return {
    key: "",
    ctrl: false,
    meta: false,
    shift: false,
    alt: false
  };
  return {
    key: String(e.key || ""),
    ctrl: !!e.ctrlKey,
    meta: !!e.metaKey,
    shift: !!e.shiftKey,
    alt: !!e.altKey
  };
}
function kbdMatch(m, ev) {
  if (!m || !ev) return false;
  const mod = !!(ev.ctrl || ev.meta);
  if (m.mod ? !mod : mod) return false;
  if (!!m.shift !== !!ev.shift) return false;
  if (!!m.alt !== !!ev.alt) return false;
  if (m.digit) return /^[1-9]$/.test(ev.key || "");
  const k = String(ev.key || "");
  if (!m.key) return false;
  if (m.key.length === 1) return k.toLowerCase() === m.key;
  return k === m.key;
}
function kbdTargetKind(f) {
  if (!f) return "plain";
  if (f.inEditor) return "editor";
  if (f.editable) return "editable";
  return "plain";
}
function kbdEntryApplies(entry, kind) {
  if (!entry || !entry.match) return false;
  if (kind === "editable") return !!entry.allowEditable;
  return true;
}
function kbdCloseTabAllowed(kind) {
  return kind === "editor" || kind === "plain";
}
function uxKbdScrollAction(prevH, nowH, physKbd) {
  return uxKeyboardOpened(prevH, nowH) && !physKbd;
}
function ctxMenuModel(kind, ctx) {
  ctx = ctx || {};
  if (kind === "tab") return [
    { id: "close", label: "Close tab" },
    { id: "closeOthers", label: "Close other tabs" },
    { id: "closeAll", label: "Close all tabs" }
  ];
  if (kind === "editor") {
    const hasSel = !!ctx.hasSel;
    return [
      { id: "cut", label: "Cut", disabled: !hasSel },
      { id: "copy", label: "Copy", disabled: !hasSel },
      { id: "paste", label: "Paste" },
      { id: "selectAll", label: "Select all" },
      { sep: true },
      {
        id: "aiExplain",
        label: "AI: explain selection / file"
      },
      { id: "aiFix", label: "AI: find + fix bugs" },
      {
        id: "inlineAi",
        label: "AI: edit selection with a prompt\u2026"
      }
    ];
  }
  return [];
}
function ctxMenuPos(x, y, w, h, winW, winH) {
  const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  return {
    left: cl(x, 8, Math.max(8, winW - w - 8)),
    top: cl(y, 8, Math.max(8, winH - h - 8))
  };
}
function keysRows() {
  return KEYMAP.map((e) => ({ keys: e.keys, what: e.what }));
}
try {
  window.__ghostKbdMouse = {
    KEYMAP,
    kbdEventFacts,
    kbdMatch,
    kbdTargetKind,
    kbdEntryApplies,
    kbdCloseTabAllowed,
    uxKbdScrollAction,
    ctxMenuModel,
    ctxMenuPos,
    keysRows
  };
} catch (e) {
}
var MEGA_FILE_THRESHOLD = 2e6;
var MEGA_CHUNK_SIZE = 131072;
function isMegaFileSize(n) {
  return typeof n === "number" && n >= MEGA_FILE_THRESHOLD;
}
function megaChunkCount(total) {
  if (typeof total !== "number" || total <= 0) return 0;
  return Math.ceil(total / MEGA_CHUNK_SIZE);
}
function megaNextOffset(chunk) {
  if (!chunk) return 0;
  return chunk.offset + chunk.length;
}
function megaPrevOffset(offset) {
  if (typeof offset !== "number" || offset <= 0) return 0;
  return Math.max(0, offset - MEGA_CHUNK_SIZE);
}
function megaIsLastChunk(chunk) {
  return !!chunk && !!chunk.eof;
}
function megaRangeText(offset, length, total) {
  if (!length) return "0 bytes of " + total;
  return "Bytes " + (offset + 1) + "-" + (offset + length) + " of " + total;
}
function megaFindInChunk(content, needle) {
  if (!content || !needle) return -1;
  return content.indexOf(needle);
}
try {
  window.__ghostMegaFile = {
    MEGA_FILE_THRESHOLD,
    MEGA_CHUNK_SIZE,
    isMegaFileSize,
    megaChunkCount,
    megaNextOffset,
    megaPrevOffset,
    megaIsLastChunk,
    megaRangeText,
    megaFindInChunk
  };
} catch (e) {
}
function syncHashMap(files) {
  const map = {};
  if (!Array.isArray(files)) return map;
  for (const f of files) {
    if (f && typeof f.path === "string" && f.path)
      map[f.path] = typeof f.sha256 === "string" ? f.sha256 : "";
  }
  return map;
}
function syncPlan(sourceMap, destMap, baseMap) {
  const copy = [], skip = [], conflict = [], destOnly = [];
  const base = baseMap || {};
  for (const path of Object.keys(sourceMap || {})) {
    const s = sourceMap[path];
    if (!(path in (destMap || {}))) {
      copy.push(path);
      continue;
    }
    const d = destMap[path];
    if (!s || !d) {
      conflict.push(path);
      continue;
    }
    if (s === d) {
      skip.push(path);
      continue;
    }
    const b = base[path];
    if (b && d === b && s !== b) copy.push(path);
    else conflict.push(path);
  }
  for (const path of Object.keys(destMap || {}))
    if (!(path in (sourceMap || {}))) destOnly.push(path);
  copy.sort();
  skip.sort();
  conflict.sort();
  destOnly.sort();
  return { copy, skip, conflict, destOnly };
}
function syncPlanFor(direction, localMap, remoteMap, baseMap) {
  return direction === "pull" ? syncPlan(remoteMap, localMap, baseMap) : syncPlan(localMap, remoteMap, baseMap);
}
function syncConflictName(path, dateStr) {
  return path + ".conflict-" + dateStr;
}
function syncResolve(plan, resolutions) {
  const acts = [];
  for (const path of plan.copy)
    acts.push({ path, action: "copy" });
  for (const path of plan.conflict) {
    const r = (resolutions || {})[path];
    acts.push({
      path,
      action: r === "mine" || r === "theirs" || r === "both" ? r : "hold"
    });
  }
  return acts;
}
function syncAllResolved(acts) {
  return acts.every((a) => a.action !== "hold");
}
function syncNextBase(sourceMap, destMap, plan, acts, conflictDate) {
  const next = {};
  const byPath = {};
  for (const a of acts) byPath[a.path] = a.action;
  for (const path of plan.skip)
    if (sourceMap[path]) next[path] = sourceMap[path];
  for (const a of acts) {
    if (a.action === "copy" || a.action === "mine" || a.action === "both")
      next[a.path] = sourceMap[a.path];
    else if (a.action === "theirs")
      next[a.path] = destMap[a.path];
    if (a.action === "both" && conflictDate)
      next[syncConflictName(a.path, conflictDate)] = destMap[a.path];
  }
  return next;
}
function syncBaseKey(peer, localWs, remoteWs) {
  return "ghostide-sync-base:" + peer + "|" + (localWs || "") + "|" + (remoteWs || "");
}
function syncPlanSummary(plan) {
  return {
    copy: plan.copy.length,
    skip: plan.skip.length,
    conflict: plan.conflict.length,
    destOnly: plan.destOnly.length
  };
}
try {
  window.__ghostSyncSafe = {
    syncHashMap,
    syncPlan,
    syncPlanFor,
    syncConflictName,
    syncResolve,
    syncAllResolved,
    syncNextBase,
    syncBaseKey,
    syncPlanSummary
  };
} catch (e) {
}
var DEP_MANIFESTS = [
  "package.json",
  "requirements.txt",
  "Pipfile",
  "pyproject.toml"
];
function depNormName(eco, name) {
  let n = String(name == null ? "" : name).trim().toLowerCase();
  if (eco === "pypi") n = n.replace(/[-_.]+/g, "-");
  return n;
}
function depParseVersion(s) {
  if (s == null) return null;
  let t = String(s).trim().replace(/^[vV]/, "");
  t = t.split("+")[0].split("-")[0];
  if (!t) return null;
  const out = [];
  for (const p of t.split(".")) {
    const m = /^(\d+)/.exec(p);
    if (!m) return null;
    out.push(parseInt(m[1], 10));
  }
  return out.length ? out : null;
}
function depCmpVer(a, b) {
  const n = Math.max(a.length, b.length, 3);
  for (let i = 0; i < n; i++) {
    const x = a[i] || 0, y = b[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}
function depClauseHit(ver, clause) {
  const c = String(clause).trim();
  if (c === "*") return true;
  let op = "", rest = c;
  for (const o of ["<=", ">=", "<", ">", "="]) {
    if (c.startsWith(o)) {
      op = o;
      rest = c.slice(o.length);
      break;
    }
  }
  const cv = depParseVersion(rest);
  if (!cv || !ver) return false;
  const cmp = depCmpVer(ver, cv);
  if (op === "<") return cmp < 0;
  if (op === "<=") return cmp <= 0;
  if (op === ">") return cmp > 0;
  if (op === ">=") return cmp >= 0;
  return cmp === 0;
}
function depBadHit(verStr, badSpec) {
  const ver = verStr ? depParseVersion(verStr) : null;
  for (const cl of String(badSpec || "").split(",")) {
    const c = cl.trim();
    if (!c) continue;
    if (c === "*") return true;
    if (!ver) continue;
    if (depClauseHit(ver, c)) return true;
  }
  return false;
}
function depNpmConstraint(rawIn) {
  const raw = String(rawIn == null ? "" : rawIn).trim();
  const out = { raw, kind: "other", check: null };
  if (!raw || raw === "*" || raw === "latest" || raw === "x" || raw === "X") {
    out.kind = "floating";
    return out;
  }
  if (/^(file|link|git|git\+|http|https|portal|workspace):/.test(raw) || raw.startsWith(".") || raw.startsWith("/")) {
    out.kind = "external";
    return out;
  }
  const m = /(\d+(?:\.\d+)?\.(?:x|X|\*)|\d+\.\d+(?:\.\d+)?(?:[-+][0-9A-Za-z.-]+)?)/.exec(raw);
  if (!m) return out;
  let tok = m[1];
  let wild = false;
  if (/(?:x|X|\*)/.test(tok)) {
    wild = true;
    tok = tok.split(".").map((p) => /^\d+$/.test(p) ? p : "0").join(".");
  }
  out.check = tok;
  out.kind = !wild && (raw === m[1] || raw === "v" + m[1]) ? "exact" : "range";
  return out;
}
function depPipConstraint(specIn) {
  const raw = String(specIn == null ? "" : specIn).trim();
  const out = { raw, kind: "other", check: null };
  if (!raw || raw === "*" || raw === "x" || raw === "X" || raw === "latest") {
    out.kind = "floating";
    return out;
  }
  if (raw.startsWith("@")) {
    out.kind = "external";
    return out;
  }
  const clauses = raw.split(",").map((s) => s.trim()).filter(Boolean);
  let min = null, exact = null, bound = null;
  for (const cl of clauses) {
    const m = /^(===|==|~=|>=|<=|>|<|!=)\s*([^\s,]+)$/.exec(cl);
    if (!m) continue;
    const op = m[1], v = m[2];
    if (op === "==" || op === "===") {
      if (v.includes("*")) {
        if (!min) min = v.replace(/\.\*$/, "");
      } else exact = v;
    } else if (op === "~=" || op === ">=" || op === ">") {
      if (!min) min = v;
    } else if (op === "<" || op === "<=") {
      if (!bound) bound = v;
    }
  }
  if (exact && clauses.length === 1) {
    out.kind = "exact";
    out.check = exact;
  } else if (exact) {
    out.kind = "range";
    out.check = exact;
  } else if (min) {
    out.kind = "range";
    out.check = min;
  } else if (bound) {
    out.kind = "range";
    out.check = bound;
  }
  return out;
}
function depPipLine(lineIn) {
  let line = String(lineIn == null ? "" : lineIn).trim();
  if (!line || line.startsWith("#")) return null;
  const hash2 = line.search(/\s#/);
  if (hash2 >= 0) line = line.slice(0, hash2).trim();
  if (!line || line.startsWith("-")) return null;
  const semi = line.indexOf(";");
  if (semi >= 0) line = line.slice(0, semi).trim();
  if (!line) return null;
  const m = /^([A-Za-z0-9._-]+)(\[[^\]]*\])?\s*(.*)$/.exec(line);
  if (!m) return null;
  const rest = (m[3] || "").trim();
  if (/:\/\//.test(line) && !rest.startsWith("@"))
    return null;
  return {
    name: m[1],
    constraint: depPipConstraint(rest)
  };
}
function depParsePackageJson(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch (e) {
    return {
      deps: [],
      error: "JSON parse failed: " + e.message
    };
  }
  const deps = [];
  for (const sec of [
    "dependencies",
    "devDependencies"
  ]) {
    const bag = obj && obj[sec];
    if (!bag || typeof bag !== "object") continue;
    for (const name of Object.keys(bag)) {
      deps.push({
        name,
        eco: "npm",
        section: sec,
        constraint: depNpmConstraint(bag[name])
      });
    }
  }
  return { deps, error: null };
}
function depParseRequirements(text) {
  const deps = [];
  for (const line of String(text).split(/\r?\n/)) {
    const d = depPipLine(line);
    if (d) deps.push({
      name: d.name,
      eco: "pypi",
      section: "",
      constraint: d.constraint
    });
  }
  return { deps, error: null };
}
function depParsePipfile(text) {
  const deps = [];
  let section = "";
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    const sm = /^\[([^\]]+)\]$/.exec(line);
    if (sm) {
      section = sm[1].trim();
      continue;
    }
    if (section !== "packages" && section !== "dev-packages") continue;
    const m = /^"?([A-Za-z0-9._-]+)"?\s*=\s*(.+)$/.exec(line);
    if (!m) continue;
    const v = m[2].trim();
    const vm = /version\s*=\s*"([^"]*)"/.exec(v);
    const spec = vm ? vm[1] : v.replace(/^"|"$/g, "");
    deps.push({
      name: m[1],
      eco: "pypi",
      section,
      constraint: depPipConstraint(spec)
    });
  }
  return { deps, error: null };
}
function depParsePyproject(text) {
  const deps = [];
  const lines = String(text).split(/\r?\n/);
  let section = "";
  let i = 0;
  const pushSpec = (specStr, sec) => {
    const d = depPipLine(specStr);
    if (d) deps.push({
      name: d.name,
      eco: "pypi",
      section: sec,
      constraint: d.constraint
    });
  };
  while (i < lines.length) {
    const line = lines[i].trim();
    i++;
    const sm = /^\[([^\]]+)\]$/.exec(line);
    if (sm) {
      section = sm[1].trim();
      continue;
    }
    if (section === "project" && /^dependencies\s*=\s*\[/.test(line)) {
      let buf = line.slice(line.indexOf("[") + 1);
      while (!buf.includes("]") && i < lines.length)
        buf += "\n" + lines[i++];
      const end = buf.indexOf("]");
      if (end >= 0) buf = buf.slice(0, end);
      for (const q of buf.matchAll(
        /"([^"]*)"|'([^']*)'/g
      ))
        pushSpec(q[1] || q[2], "project");
      continue;
    }
    if (section === "tool.poetry.dependencies" || section === "tool.poetry.dev-dependencies") {
      const m = /^"?([A-Za-z0-9._-]+)"?\s*=\s*(.+)$/.exec(line);
      if (!m) continue;
      if (depNormName("pypi", m[1]) === "python")
        continue;
      const v = m[2].trim();
      const vm = /version\s*=\s*"([^"]*)"/.exec(v);
      let spec = vm ? vm[1] : v.replace(/^"|"$/g, "");
      spec = spec.replace(/^[~^]\s*/, ">=");
      if (!/^(==|>=|<=|>|<|~=)/.test(spec) && depParseVersion(spec))
        spec = "==" + spec;
      deps.push({
        name: m[1],
        eco: "pypi",
        section,
        constraint: depPipConstraint(spec)
      });
    }
  }
  return { deps, error: null };
}
var DEP_PARSERS = {
  "package.json": depParsePackageJson,
  "requirements.txt": depParseRequirements,
  "Pipfile": depParsePipfile,
  "pyproject.toml": depParsePyproject
};
function depScanProject(files, snapshot) {
  const entries = snapshot && snapshot.entries || [];
  const byKey = /* @__PURE__ */ new Map();
  for (const e of entries)
    byKey.set(e.ecosystem + ":" + depNormName(e.ecosystem, e.name), e);
  const scan = {
    snapshotDate: snapshot && snapshot.snapshotDate || "unknown",
    snapshotEntries: entries.length,
    manifests: [],
    conflicts: [],
    counts: {
      total: 0,
      flagged: 0,
      unpinned: 0,
      unchecked: 0,
      conflicts: 0
    }
  };
  const groups = /* @__PURE__ */ new Map();
  for (const f of files || []) {
    const parser3 = DEP_PARSERS[f.file];
    if (!parser3) continue;
    const parsed = parser3(String(
      f.text == null ? "" : f.text
    ));
    const man = {
      file: f.file,
      error: parsed.error || null,
      deps: []
    };
    for (const d of parsed.deps || []) {
      const dep = {
        name: d.name,
        eco: d.eco,
        file: f.file,
        section: d.section || "",
        constraint: d.constraint.raw,
        kind: d.constraint.kind,
        check: d.constraint.check,
        state: "unchecked",
        entry: null
      };
      const entry = byKey.get(d.eco + ":" + depNormName(d.eco, d.name));
      if (entry && depBadHit(
        d.constraint.check,
        entry.bad
      )) {
        dep.state = "flagged";
        dep.entry = entry;
      } else if (d.constraint.kind === "floating") {
        dep.state = "unpinned";
      }
      man.deps.push(dep);
      scan.counts.total++;
      scan.counts[dep.state]++;
      const key = d.eco + ":" + depNormName(d.eco, d.name);
      if (!groups.has(key)) groups.set(
        key,
        {
          eco: d.eco,
          name: d.name,
          constraints: /* @__PURE__ */ new Set(),
          files: /* @__PURE__ */ new Set()
        }
      );
      const g = groups.get(key);
      g.constraints.add(d.constraint.raw);
      g.files.add(f.file);
    }
    scan.manifests.push(man);
  }
  for (const g of groups.values()) {
    if (g.constraints.size > 1)
      scan.conflicts.push({
        eco: g.eco,
        name: g.name,
        constraints: [...g.constraints],
        files: [...g.files]
      });
  }
  scan.counts.conflicts = scan.conflicts.length;
  return scan;
}
function depScanHeaderText(scan) {
  return "Offline snapshot dated " + scan.snapshotDate + " - " + scan.snapshotEntries + " entries, a curated starter set, not a live feed. The scan reads only this project's manifests and that snapshot: nothing is looked up online and no file is changed.";
}
function depRowText(dep) {
  const c = dep.constraint ? " " + dep.constraint : "";
  if (dep.state === "flagged")
    return "\u26A0 " + dep.name + c + " - in the offline snapshot (" + dep.entry.kind + ") - tap for the note";
  if (dep.state === "unpinned")
    return "\u2022 " + dep.name + " - no version pinned (hygiene note)";
  return "\u2022 " + dep.name + c + " - no snapshot entry; not checked against live data";
}
function depDetailText(dep, snapshotDate) {
  const lines = [
    dep.name + " (" + dep.eco + ")",
    "Declared: " + (dep.constraint || "(no constraint)") + (dep.section ? "  [" + dep.section + "]" : ""),
    "From: " + dep.file
  ];
  if (dep.state === "flagged" && dep.entry) {
    lines.push("Snapshot entry: " + dep.entry.kind + " - versions " + dep.entry.bad + " (" + dep.entry.ref + ")");
    lines.push(dep.entry.note);
  } else if (dep.state === "unpinned") {
    lines.push("No version is pinned for this dependency. That is a hygiene note, not a finding: an unpinned dependency resolves to whatever the registry serves at install time.");
  } else {
    lines.push("No entry in the offline snapshot mentions this dependency. The snapshot is a small starter set, so this means only that - it is not a finding either way.");
  }
  lines.push("Compared against the bundled snapshot dated " + snapshotDate + ", on this device, with no lookup online.");
  return lines.join("\n");
}
function depReportText(scan, project, dateStr) {
  const lines = [
    "Dependency health report",
    "Project: " + (project || "this project"),
    "Date: " + dateStr,
    "Offline snapshot dated " + scan.snapshotDate + " (" + scan.snapshotEntries + " entries) - a curated starter set, not a live feed.",
    "Checked on this device against that snapshot only. Nothing was looked up online, and no manifest was changed.",
    ""
  ];
  if (!scan.manifests.length) {
    lines.push("No dependency manifests found at the workspace root (looked for " + DEP_MANIFESTS.join(", ") + ").");
  }
  for (const man of scan.manifests) {
    lines.push(man.file);
    if (man.error) {
      lines.push("  Could not parse this file: " + man.error + " - skipped.");
      continue;
    }
    if (!man.deps.length) {
      lines.push("  No dependencies declared.");
      continue;
    }
    for (const dep of man.deps) {
      const c = dep.constraint ? " " + dep.constraint : "";
      if (dep.state === "flagged")
        lines.push("  [FLAGGED] " + dep.name + c + " - " + dep.entry.kind + ": " + dep.entry.note + " (" + dep.entry.ref + ")");
      else if (dep.state === "unpinned")
        lines.push("  [UNPINNED] " + dep.name + " - no version pinned (hygiene note)");
      else
        lines.push("  [NO ENTRY] " + dep.name + c + " - no snapshot entry; not checked against live data");
    }
  }
  if (scan.conflicts.length) {
    lines.push("", "Conflicting entries");
    for (const cf of scan.conflicts)
      lines.push("  " + cf.name + ": " + cf.constraints.map((x) => '"' + x + '"').join(" vs ") + " (" + cf.files.join(", ") + ")");
  }
  lines.push(
    "",
    "Summary: " + scan.counts.total + " dependencies - " + scan.counts.flagged + " in the snapshot, " + scan.counts.unpinned + " unpinned, " + scan.counts.unchecked + " with no snapshot entry, " + scan.counts.conflicts + " conflicting."
  );
  return lines.join("\n");
}
try {
  window.__ghostDepHealth = {
    DEP_MANIFESTS,
    depNormName,
    depParseVersion,
    depCmpVer,
    depBadHit,
    depNpmConstraint,
    depPipConstraint,
    depPipLine,
    depParsePackageJson,
    depParseRequirements,
    depParsePipfile,
    depParsePyproject,
    depScanProject,
    depScanHeaderText,
    depRowText,
    depDetailText,
    depReportText
  };
} catch (e) {
}
function jsRunTitle(d) {
  let t = "$ " + d.cmd + "  \xB7  exit " + d.code + "  \xB7  " + d.ms + " ms";
  if (d && d.engine) t += "  \xB7  " + d.engine;
  return t;
}
try {
  window.__ghostJsRun = { jsRunTitle };
} catch (e) {
}
var BUILTIN_FORMAT_TOOL = "Built-in formatter";
var FORMAT_HTML_VOID = {
  area: 1,
  base: 1,
  br: 1,
  col: 1,
  embed: 1,
  hr: 1,
  img: 1,
  input: 1,
  link: 1,
  meta: 1,
  param: 1,
  source: 1,
  track: 1,
  wbr: 1
};
var FORMAT_HTML_RAW = {
  script: 1,
  style: 1,
  pre: 1,
  textarea: 1
};
var FORMAT_JS_KEYWORDS = {
  "return": 1,
  "typeof": 1,
  "case": 1,
  "delete": 1,
  "void": 1,
  "in": 1,
  "of": 1,
  "instanceof": 1,
  "new": 1,
  "yield": 1,
  "await": 1,
  "else": 1,
  "do": 1,
  "throw": 1
};
var FORMAT_PY_PREFIXES = {
  r: 1,
  u: 1,
  b: 1,
  f: 1,
  rb: 1,
  br: 1,
  rf: 1,
  fr: 1,
  ur: 1,
  ru: 1
};
function formatIndentStr(indent2) {
  return indent2 === 4 ? "    " : "  ";
}
function builtinFormatLang(path) {
  const m = /\.([A-Za-z0-9]+)$/.exec(path || "");
  const ext = m ? m[1].toLowerCase() : "";
  if (ext === "json") return "json";
  if (ext === "js" || ext === "mjs" || ext === "cjs")
    return "javascript";
  if (ext === "css") return "css";
  if (ext === "html" || ext === "htm") return "html";
  if (ext === "py") return "python";
  return null;
}
function formatBraceScan(text, opts) {
  const lines = [];
  const newCur = (prot) => ({
    prot: !!prot,
    opens: 0,
    closes: 0,
    lead: 0,
    leadOpen: true
  });
  let cur = newCur(false);
  const stack = [{ t: "code", interp: false, depth: 0 }];
  let brace = 0, paren = 0, brack = 0;
  let prev = "op";
  const n = text.length;
  let i = 0;
  const top = () => stack[stack.length - 1];
  const fail = (reason) => ({ ok: false, reason });
  while (i < n) {
    const ch = text[i];
    if (ch === "\n") {
      const t0 = top().t;
      if (t0 === "sq" || t0 === "dq") {
        let bs = 0, k = i - 1;
        while (k >= 0 && text[k] === "\\") {
          bs++;
          k--;
        }
        if (bs % 2 === 0)
          return fail("unterminated string literal - built-in formatter cannot tokenize this file");
      }
      if (t0 === "re" || t0 === "cc")
        return fail("unterminated regular expression - built-in formatter cannot tokenize this file");
      lines.push(cur);
      if (top().t === "lc") stack.pop();
      const t = top().t;
      cur = newCur(t === "tpl" || t === "bc" || t === "sq" || t === "dq" || t === "re" || t === "cc");
      i++;
      continue;
    }
    const fr = top();
    if (fr.t === "lc") {
      i++;
      continue;
    }
    if (fr.t === "bc") {
      if (ch === "*" && text[i + 1] === "/") {
        stack.pop();
        i += 2;
      } else i++;
      continue;
    }
    if (fr.t === "sq" || fr.t === "dq") {
      const q = fr.t === "sq" ? "'" : '"';
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === q) {
        stack.pop();
        prev = "value";
        i++;
        continue;
      }
      i++;
      continue;
    }
    if (fr.t === "tpl") {
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === "`") {
        stack.pop();
        prev = "value";
        i++;
        continue;
      }
      if (ch === "$" && text[i + 1] === "{") {
        stack.push({ t: "code", interp: true, depth: 0 });
        i += 2;
        continue;
      }
      i++;
      continue;
    }
    if (fr.t === "re") {
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === "[") {
        stack.push({ t: "cc" });
        i++;
        continue;
      }
      if (ch === "/") {
        stack.pop();
        i++;
        while (i < n && /[a-z]/i.test(text[i])) i++;
        prev = "value";
        continue;
      }
      i++;
      continue;
    }
    if (fr.t === "cc") {
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === "]") stack.pop();
      i++;
      continue;
    }
    if (ch === " " || ch === "	" || ch === "\r" || ch === "\f" || ch === "\v") {
      i++;
      continue;
    }
    if (ch === "/" && text[i + 1] === "/" && opts.lineComments) {
      stack.push({ t: "lc" });
      cur.leadOpen = false;
      i += 2;
      continue;
    }
    if (ch === "/" && text[i + 1] === "*") {
      stack.push({ t: "bc" });
      cur.leadOpen = false;
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"') {
      stack.push({ t: ch === "'" ? "sq" : "dq" });
      cur.leadOpen = false;
      i++;
      continue;
    }
    if (ch === "`" && opts.templates) {
      stack.push({ t: "tpl" });
      cur.leadOpen = false;
      i++;
      continue;
    }
    if (ch === "/" && opts.regex && prev !== "value") {
      stack.push({ t: "re" });
      cur.leadOpen = false;
      i++;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(text[j])) j++;
      prev = FORMAT_JS_KEYWORDS[text.slice(i, j)] ? "op" : "value";
      cur.leadOpen = false;
      i = j;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_.$]/.test(text[j])) j++;
      prev = "value";
      cur.leadOpen = false;
      i = j;
      continue;
    }
    if (ch === "+" && text[i + 1] === "+" || ch === "-" && text[i + 1] === "-") {
      prev = "value";
      cur.leadOpen = false;
      i += 2;
      continue;
    }
    if (ch === "{") {
      if (fr.interp) fr.depth++;
      brace++;
      cur.opens++;
      prev = "op";
      cur.leadOpen = false;
      i++;
      continue;
    }
    if (ch === "}") {
      if (fr.interp && fr.depth === 0) {
        stack.pop();
        prev = "value";
        i++;
        continue;
      }
      brace--;
      if (brace < 0)
        return fail("unbalanced braces (} with no {) - built-in formatter cannot tokenize this file");
      cur.closes++;
      if (cur.leadOpen) cur.lead++;
      prev = "value";
      i++;
      continue;
    }
    if (ch === "(") {
      paren++;
      prev = "op";
      cur.leadOpen = false;
      i++;
      continue;
    }
    if (ch === ")") {
      paren--;
      if (paren < 0)
        return fail("unbalanced parentheses - built-in formatter cannot tokenize this file");
      prev = "value";
      i++;
      continue;
    }
    if (ch === "[") {
      brack++;
      prev = "op";
      cur.leadOpen = false;
      i++;
      continue;
    }
    if (ch === "]") {
      brack--;
      if (brack < 0)
        return fail("unbalanced brackets - built-in formatter cannot tokenize this file");
      prev = "value";
      i++;
      continue;
    }
    prev = "op";
    cur.leadOpen = false;
    i++;
  }
  lines.push(cur);
  if (stack.length !== 1)
    return fail("unterminated string, template or comment - built-in formatter cannot tokenize this file");
  if (brace !== 0 || paren !== 0 || brack !== 0)
    return fail("unbalanced braces, parentheses or brackets - built-in formatter cannot tokenize this file");
  return { ok: true, lines };
}
function formatHtmlScan(text) {
  const lines = [];
  const newCur = (prot) => ({
    prot: !!prot,
    opens: 0,
    closes: 0,
    lead: 0,
    leadOpen: true
  });
  let cur = newCur(false);
  const stack = [];
  let mode = "text";
  let rawName = "", tagName = "", tagClose = false, tagQuote = "", tagLast = "";
  const n = text.length;
  let i = 0;
  const fail = (reason) => ({ ok: false, reason });
  while (i < n) {
    const ch = text[i];
    if (ch === "\n") {
      lines.push(cur);
      cur = newCur(mode === "raw" || mode === "comment");
      i++;
      continue;
    }
    if (mode === "comment") {
      if (text.startsWith("-->", i)) {
        mode = "text";
        i += 3;
      } else i++;
      continue;
    }
    if (mode === "decl") {
      if (ch === ">") mode = "text";
      i++;
      continue;
    }
    if (mode === "raw") {
      if (ch === "<" && text.slice(i + 1, i + 2 + rawName.length).toLowerCase() === "/" + rawName && /[\s/>]/.test(text[i + 2 + rawName.length] || ">")) {
        mode = "tag";
        tagClose = true;
        tagName = rawName;
        tagQuote = "";
        tagLast = "";
        i += 2 + rawName.length;
        continue;
      }
      i++;
      continue;
    }
    if (mode === "tag") {
      if (tagQuote) {
        if (ch === tagQuote) tagQuote = "";
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        tagQuote = ch;
        i++;
        continue;
      }
      if (ch === ">") {
        if (tagClose) {
          cur.closes++;
          if (cur.leadOpen) cur.lead++;
          const at = stack.lastIndexOf(tagName);
          if (at < 0)
            return fail("closing tag </" + tagName + "> with no matching open tag - built-in formatter cannot tokenize this file");
          stack.length = at;
          mode = "text";
        } else {
          cur.leadOpen = false;
          const selfClose = tagLast === "/" || !!FORMAT_HTML_VOID[tagName];
          if (!selfClose) {
            cur.opens++;
            stack.push(tagName);
            if (FORMAT_HTML_RAW[tagName]) {
              mode = "raw";
              rawName = tagName;
            } else mode = "text";
          } else mode = "text";
        }
        i++;
        continue;
      }
      if (!/\s/.test(ch)) tagLast = ch;
      i++;
      continue;
    }
    if (ch === "<") {
      if (text.startsWith("<!--", i)) {
        mode = "comment";
        i += 4;
        continue;
      }
      const c1 = text[i + 1] || "";
      if (c1 === "!" || c1 === "?") {
        mode = "decl";
        i += 2;
        continue;
      }
      if (c1 === "/" && /[A-Za-z]/.test(text[i + 2] || "")) {
        let j = i + 2;
        while (j < n && /[A-Za-z0-9-]/.test(text[j])) j++;
        tagName = text.slice(i + 2, j).toLowerCase();
        tagClose = true;
        tagQuote = "";
        tagLast = "";
        mode = "tag";
        i = j;
        continue;
      }
      if (/[A-Za-z]/.test(c1)) {
        let j = i + 1;
        while (j < n && /[A-Za-z0-9-]/.test(text[j])) j++;
        tagName = text.slice(i + 1, j).toLowerCase();
        tagClose = false;
        tagQuote = "";
        tagLast = "";
        mode = "tag";
        i = j;
        continue;
      }
      cur.leadOpen = false;
      i++;
      continue;
    }
    if (!/\s/.test(ch)) cur.leadOpen = false;
    i++;
  }
  lines.push(cur);
  if (mode !== "text")
    return fail("unterminated tag, comment or raw element - built-in formatter cannot tokenize this file");
  if (stack.length)
    return fail("unclosed <" + stack[stack.length - 1] + "> tag - built-in formatter cannot tokenize this file");
  return { ok: true, lines };
}
function formatReindent(text, scan, indent2) {
  const unit = formatIndentStr(indent2);
  const rawLines = text.split("\n");
  let depth = 0;
  const out = rawLines.map((raw, idx) => {
    const info = scan.lines[idx];
    const cr = raw.endsWith("\r") ? "\r" : "";
    const body = cr ? raw.slice(0, -1) : raw;
    let result;
    if (!info || info.prot) result = raw;
    else {
      const content = body.replace(/\s+$/, "").replace(/^\s+/, "");
      if (!content) result = cr;
      else {
        const d = Math.max(0, depth - info.lead);
        result = unit.repeat(d) + content + cr;
      }
    }
    if (info) depth += info.opens - info.closes;
    return result;
  });
  return out.join("\n");
}
function formatBraceLanguage(text, lang, indent2) {
  const opts = lang === "css" ? {
    lineComments: false,
    templates: false,
    regex: false
  } : {
    lineComments: true,
    templates: true,
    regex: true
  };
  const scan = formatBraceScan(text, opts);
  if (!scan.ok) return scan;
  return {
    ok: true,
    text: formatReindent(text, scan, indent2)
  };
}
function formatPythonScan(text) {
  const rawLines = text.split("\n");
  const lines = [];
  let mode = "code", rawStr = false;
  for (const line of rawLines) {
    const inStr = mode !== "code";
    let j = 0;
    while (j < line.length) {
      const ch = line[j];
      if (mode === "comment") break;
      if (mode === "code") {
        if (ch === "#") {
          mode = "comment";
          break;
        }
        if (ch === "'" || ch === '"') {
          let k = j - 1, prefix = "";
          while (k >= 0 && /[A-Za-z]/.test(line[k])) {
            prefix = line[k] + prefix;
            k--;
          }
          rawStr = !!FORMAT_PY_PREFIXES[prefix.toLowerCase()];
          const triple = line.slice(j, j + 3) === ch + ch + ch;
          mode = triple ? ch === "'" ? "tsq" : "tdq" : ch === "'" ? "sq" : "dq";
          j += triple ? 3 : 1;
          continue;
        }
        j++;
        continue;
      }
      const q = mode === "sq" || mode === "tsq" ? "'" : '"';
      if (!rawStr && ch === "\\") {
        j += 2;
        continue;
      }
      if (mode === "tsq" || mode === "tdq") {
        if (line.startsWith(q + q + q, j)) {
          mode = "code";
          j += 3;
          continue;
        }
        j++;
        continue;
      }
      if (ch === q) {
        mode = "code";
        j++;
        continue;
      }
      j++;
    }
    const endsCode = mode === "code" || mode === "comment";
    if (mode === "comment") mode = "code";
    if (mode === "sq" || mode === "dq") {
      let bs = 0, k = line.length - 1;
      while (k >= 0 && line[k] === "\\") {
        bs++;
        k--;
      }
      if (rawStr || bs % 2 === 0)
        return {
          ok: false,
          reason: "unterminated string literal - built-in formatter cannot tokenize this file"
        };
    }
    lines.push({ inStr, endsCode });
  }
  if (mode !== "code")
    return {
      ok: false,
      reason: "unterminated string literal - built-in formatter cannot tokenize this file"
    };
  return { ok: true, lines };
}
function formatPythonBasic(text, indent2) {
  const scan = formatPythonScan(text);
  if (!scan.ok) return scan;
  const unit = formatIndentStr(indent2);
  const rawLines = text.split("\n");
  const out = [];
  let blanks = 0;
  for (let idx = 0; idx < rawLines.length; idx++) {
    const raw = rawLines[idx];
    const info = scan.lines[idx];
    if (info && info.inStr) {
      out.push(raw);
      blanks = 0;
      continue;
    }
    const cr = raw.endsWith("\r") ? "\r" : "";
    let body = cr ? raw.slice(0, -1) : raw;
    const lead = /^[\t ]*/.exec(body)[0];
    if (lead.indexOf("	") >= 0)
      body = lead.replace(/\t/g, unit) + body.slice(lead.length);
    if (!info || info.endsCode)
      body = body.replace(/\s+$/, "");
    if (body === "") {
      blanks++;
      if (blanks > 2) continue;
      out.push(cr);
      continue;
    }
    blanks = 0;
    out.push(body + cr);
  }
  while (out.length && (out[out.length - 1] === "" || out[out.length - 1] === "\r"))
    out.pop();
  if (!out.length)
    return { ok: true, text: text === "" ? "" : "\n" };
  return { ok: true, text: out.join("\n") + "\n" };
}
function formatJsonBuiltin(text, indent2) {
  let value;
  try {
    value = JSON.parse(text);
  } catch (e) {
    return {
      ok: false,
      reason: "Invalid JSON: " + e.message
    };
  }
  return { ok: true, text: JSON.stringify(
    value,
    null,
    formatIndentStr(indent2)
  ) + "\n" };
}
function builtinFormat(text, lang, indent2) {
  if (lang === "json")
    return formatJsonBuiltin(text, indent2);
  if (lang === "javascript")
    return formatBraceLanguage(
      text,
      "javascript",
      indent2
    );
  if (lang === "css")
    return formatBraceLanguage(text, "css", indent2);
  if (lang === "html") {
    const scan = formatHtmlScan(text);
    if (!scan.ok) return scan;
    return {
      ok: true,
      text: formatReindent(text, scan, indent2)
    };
  }
  if (lang === "python")
    return formatPythonBasic(text, indent2);
  return {
    ok: false,
    reason: "the built-in formatter does not cover " + (lang || "this file type")
  };
}
function ghostFormatText(path, text, indent2) {
  const lang = builtinFormatLang(path);
  if (!lang)
    return {
      ok: false,
      lang: null,
      tool: BUILTIN_FORMAT_TOOL,
      reason: "no built-in formatter for this file type"
    };
  const r = builtinFormat(text, lang, indent2);
  r.lang = lang;
  r.tool = BUILTIN_FORMAT_TOOL;
  return r;
}
try {
  window.__ghostFormat = {
    BUILTIN_FORMAT_TOOL,
    builtinFormatLang,
    builtinFormat,
    ghostFormatText
  };
} catch (e) {
}
function currentDocIsLarge() {
  try {
    return !!(view && view.state && isLargeFileSize(view.state.doc.length));
  } catch (e) {
    return false;
  }
}
function updateLargeChip() {
  const chip = $("largeChip");
  if (!chip) return;
  if (currentFile && currentDocIsLarge()) {
    chip.textContent = "Large file mode: checks, LSP + autocomplete off";
    chip.classList.remove("hidden");
  } else {
    chip.classList.add("hidden");
  }
}
var wrapComp = new Compartment();
function wrapExt() {
  return settings.wrap ? EditorView.lineWrapping : [];
}
var indentComp = new Compartment();
function indentExt() {
  return indentUnit.of(settings.indent === 4 ? "    " : "  ");
}
var wsComp = new Compartment();
function wsExt() {
  return settings.whitespace ? highlightWhitespace() : [];
}
var diagComp = new Compartment();
function diagExt() {
  return settings.diag === false ? [] : lintGutter();
}
var foldComp = new Compartment();
function foldExt() {
  return settings.fold === false ? codeFolding() : [codeFolding(), foldGutter()];
}
var view = new EditorView({
  parent: $("editor"),
  state: EditorState.create({
    doc: "// Open a file from the left, or create a new one.\n",
    extensions: baseExtensions(null)
  })
});
function baseExtensions(path, large) {
  const lang = langFor(path || "");
  if (large === void 0) {
    const st = path ? tabStates.get(path) : null;
    large = !!(st && isLargeFileSize(st.doc.length));
  }
  return [
    basicSetup,
    oneDark,
    ghostTheme,
    syntaxHighlighting(ghostHighlight),
    bpVersion,
    bpGutter,
    ghostField,
    /* v3.30.0 UX pass: scroll margins come from the
       UXPASS pure block (defined above, before this view
       exists - no TDZ risk). The facet callback runs at
       scroll time, so it reads the CURRENT width: phone
       widths get a bottom margin that keeps the cursor
       line off the keyboard edge; desktop gets null
       (CodeMirror defaults, unchanged). */
    EditorView.scrollMargins.of(() => uxScrollMarginsFor(window.innerWidth)),
    keymap.of([indentWithTab]),
    Prec.high(keymap.of([
      { key: "Tab", run: acceptGhost },
      { key: "Escape", run: (v) => {
        clearGhost(v);
        return !!ghost;
      } },
      { key: "Mod-s", run: () => {
        saveFile();
        return true;
      } }
    ])),
    /* VS Code keymap pack (Phase 8): comment toggle, move/copy/
       delete line, select next occurrence. Commands are imported
       at the top of the module - safe to reference here. */
    keymap.of([
      { key: "Mod-/", run: toggleComment },
      { key: "Alt-ArrowUp", run: moveLineUp },
      { key: "Alt-ArrowDown", run: moveLineDown },
      { key: "Shift-Alt-ArrowDown", run: copyLineDown },
      { key: "Mod-Shift-k", run: deleteLine },
      { key: "Mod-d", run: selectNextOccurrence },
      /* Roadmap G31: multi-cursor pack completion -
         add cursor above/below and select all occurrences
         (Mod-d step-by-step and Mod-Shift-d for all). */
      { key: "Mod-Alt-ArrowUp", run: (v) => addCursorLine(v, -1) },
      { key: "Mod-Alt-ArrowDown", run: (v) => addCursorLine(v, 1) },
      { key: "Mod-Shift-d", run: selectAllOccurrences }
    ]),
    wrapComp.of(large ? [] : wrapExt()),
    indentComp.of(indentExt()),
    wsComp.of(large ? [] : wsExt()),
    diagComp.of(large ? [] : diagExt()),
    foldComp.of(large ? codeFolding() : foldExt()),
    /* v3.34.0: the language extension finally goes IN
       the list, via langComp. The pre-3.34 code computed
       `const lang = langFor(...)` at the top of this
       function and never installed it - the main pane
       ran with no Lezer language at all (the split pane
       did install it). langComp also gives lazy packs
       their reconfigure path (see LAZYLANG). */
    langComp.of(lang || []),
    /* Desktop Cycle 2 (D4): LSP hover, completion and
       go-to-definition (F12). The three factories are
       hoisted function declarations further down (the
       TDZ rule): constructing the extensions here only
       stores the references; they run on user input,
       long after the module has fully loaded.
       v3.28: in Large File Mode none of the three are
       installed - no hover, no completion, no F12. */
    ...large ? [] : [
      lspHoverExt(),
      lspCompletionExt(),
      keymap.of([{ key: "F12", run: (v) => {
        lspGoToDefinition(v);
        return true;
      } }])
    ],
    keymap.of(foldKeymap),
    EditorView.updateListener.of((u) => {
      if (u.selectionSet || u.docChanged) {
        const head = u.state.selection.main.head;
        const line = u.state.doc.lineAt(head);
        const selM = u.state.selection.main;
        $("cursorPos").textContent = cursorStatus(
          line.number,
          head - line.from + 1,
          u.state.doc.lines,
          u.state.doc.length,
          selM.empty ? 0 : selM.to - selM.from,
          selM.empty ? 0 : u.state.doc.lineAt(selM.to).number - line.number + 1,
          selM.empty ? 0 : (u.state.doc.sliceString(selM.from, selM.to).match(/\S+/g) || []).length
        );
        $("fileType").textContent = langName(currentFile);
        updateCrumbs();
      }
      if (u.docChanged) {
        updateLargeChip();
        if (!accepting) {
          clearGhost(u.view);
          scheduleInfill(u.view);
        }
        if (currentFile && !dirty) {
          dirty = true;
          setSaveState("unsaved changes");
        }
        if (currentFile && dirty) setSaveState("unsaved changes");
        if (currentFile && !tabDirty.get(currentFile)) {
          tabDirty.set(currentFile, true);
          renderTabs();
        }
        if (currentFile) queueDraftSave();
        if (currentFile) queueDiagnostics();
        if (currentFile) queueLspChange();
        if (currentFile) queueAutosave();
      }
    })
  ];
}
function acceptGhost(v) {
  if (!ghost) return false;
  accepting = true;
  const { from, text } = ghost;
  ghost = null;
  v.dispatch({
    changes: { from, insert: text },
    selection: { anchor: from + text.length },
    effects: setGhost.of(null)
  });
  accepting = false;
  $("acceptChip").classList.add("hidden");
  $("autocompleteState").textContent = "autocomplete: accepted";
  return true;
}
var infillTimer = null;
var infillSeq = 0;
function scheduleInfill(v) {
  if (!modelUp) return;
  if (!settings.autocomplete) return;
  if (v && v.state && !infillAllowedForLength(v.state.doc.length)) return;
  clearTimeout(infillTimer);
  $("autocompleteState").textContent = "autocomplete: thinking\u2026";
  infillTimer = setTimeout(() => runInfill(v), settings.infillDelay);
}
async function runInfill(v) {
  const seq = ++infillSeq;
  const state = v.state;
  const pos = state.selection.main.head;
  if (state.selection.main.from !== state.selection.main.to) return;
  const doc = state.doc.toString();
  const prefix = doc.slice(
    Math.max(0, pos - BEHAVIOR.infill.prefixChars),
    pos
  );
  const suffix = doc.slice(pos, pos + BEHAVIOR.infill.suffixChars);
  if (prefix.trim().length < 3) return;
  try {
    const r = await fetch("/api/infill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prefix,
        suffix,
        max_tokens: settings.infillTokens
      })
    });
    const d = await r.json();
    if (seq !== infillSeq) return;
    let text = (d.content || "").replace(/\s+$/, "");
    if (!text) {
      $("autocompleteState").textContent = "autocomplete: no suggestion";
      return;
    }
    text = text.split("\n\n")[0].split("\n").slice(0, BEHAVIOR.infill.maxLines).join("\n");
    if (v.state.doc.toString() !== doc || v.state.selection.main.head !== pos) return;
    showGhost(v, pos, text);
  } catch (e) {
    $("autocompleteState").textContent = "autocomplete: model unreachable";
  }
}
function setSaveState(t) {
  $("saveState").textContent = t;
}
var draftTimer = null;
var pendingDraft = null;
function draftKey(path) {
  return "ghostide-draft:" + path;
}
function queueDraftSave() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    try {
      localStorage.setItem(draftKey(currentFile), JSON.stringify({
        content: view.state.doc.toString(),
        ts: Date.now()
      }));
    } catch (e) {
    }
  }, 3e3);
}
var autosaveTimer = null;
function queueAutosave() {
  if (settings.autosave !== "delay") return;
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    if (currentFile && dirty) saveFile();
  }, 2e3);
}
function checkDraft(path, diskContent) {
  pendingDraft = null;
  $("draftBar").classList.add("hidden");
  let raw = null;
  try {
    raw = localStorage.getItem(draftKey(path));
  } catch (e) {
    return;
  }
  if (!raw) return;
  let d = null;
  try {
    d = JSON.parse(raw);
  } catch (e) {
    return;
  }
  if (!d || d.content === diskContent) return;
  pendingDraft = d;
  $("draftText").textContent = "Unsaved draft from " + new Date(d.ts).toLocaleTimeString() + " differs from the saved file.";
  $("draftBar").classList.remove("hidden");
}
var fileFilterText = (() => {
  try {
    return localStorage.getItem("ghostide.fileFilter") || "";
  } catch (e) {
    return "";
  }
})();
if (fileFilterText) $("fileFilter").value = fileFilterText;
$("fileFilter").addEventListener("input", (e) => {
  fileFilterText = e.target.value.trim().toLowerCase();
  try {
    localStorage.setItem(
      "ghostide.fileFilter",
      fileFilterText
    );
  } catch (e2) {
  }
  loadFiles();
});
var collapsedDirs = /* @__PURE__ */ new Set();
try {
  collapsedDirs = new Set(JSON.parse(
    localStorage.getItem("ghostide-collapsed") || "[]"
  ));
} catch (e) {
}
function saveCollapsed() {
  try {
    localStorage.setItem(
      "ghostide-collapsed",
      JSON.stringify([...collapsedDirs])
    );
  } catch (e) {
  }
}
function isHiddenByCollapse(path) {
  const parts = path.split("/");
  for (let i = 1; i < parts.length; i++) {
    if (collapsedDirs.has(parts.slice(0, i).join("/"))) return true;
  }
  return false;
}
var treeSortMode = (() => {
  try {
    return localStorage.getItem("ghostide.treeSort") || "server";
  } catch (e) {
    return "server";
  }
})();
function treeOrder(files) {
  if (treeSortMode !== "name") return files;
  return files.slice().sort((a, b) => a.path.toLowerCase() < b.path.toLowerCase() ? -1 : a.path.toLowerCase() > b.path.toLowerCase() ? 1 : 0);
}
var treeSortBtn = $("treeSortBtn");
if (treeSortBtn)
  treeSortBtn.onclick = () => {
    treeSortMode = treeSortMode === "name" ? "server" : "name";
    try {
      localStorage.setItem(
        "ghostide.treeSort",
        treeSortMode
      );
    } catch (e) {
    }
    loadFiles();
  };
async function loadFiles() {
  const r = await fetch("/api/files");
  const d = await r.json();
  watchObserve(d.files || []);
  const tree = $("fileTree");
  tree.innerHTML = "";
  for (const f of treeOrder(d.files)) {
    if (fileFilterText) {
      if (f.type !== "file") continue;
      if (!f.path.toLowerCase().includes(fileFilterText)) continue;
    } else if (isHiddenByCollapse(f.path)) continue;
    const row = document.createElement("div");
    row.className = "fileRow";
    const el = document.createElement("div");
    const depth = f.path.split("/").length - 1;
    el.style.paddingLeft = 6 + depth * 14 + "px";
    el.className = f.type;
    const baseName = f.path.split("/").pop();
    if (f.type === "dir") {
      const closed = collapsedDirs.has(f.path);
      const kids = (d.files || []).filter((x) => x.type === "file" && x.path.startsWith(f.path + "/")).length;
      el.textContent = (closed ? "\u25B8 \u{1F4C1} " : "\u25BE \u{1F4C2} ") + baseName + (kids ? " (" + kids + ")" : "");
      el.onclick = () => {
        if (closed) collapsedDirs.delete(f.path);
        else collapsedDirs.add(f.path);
        saveCollapsed();
        loadFiles();
      };
    } else {
      el.textContent = fileIcon(f.path) + " " + baseName;
      if (watchChanged.has(f.path))
        el.textContent += " \u25CF";
      if (gitDirtyPaths.has(f.path))
        el.textContent += " \u25C6";
      if (f.path === currentFile) el.classList.add("active");
      el.onclick = () => openFile(f.path);
    }
    const menu = document.createElement("button");
    menu.className = "fileMenuBtn";
    menu.textContent = "\u22EF";
    menu.title = "Rename or delete";
    menu.setAttribute(
      "aria-label",
      "File options for " + f.path
    );
    menu.onclick = (e) => {
      e.stopPropagation();
      showFileMenu(f, e);
    };
    el.oncontextmenu = (e) => {
      e.preventDefault();
      showFileMenu(f, e);
    };
    row.appendChild(el);
    row.appendChild(menu);
    tree.appendChild(row);
  }
  refreshGit();
}
var menuTarget = null;
function showFileMenu(f, e) {
  menuTarget = f;
  const m = $("fileMenu");
  m.classList.remove("hidden");
  const r = e.target.getBoundingClientRect();
  m.style.top = r.bottom + 4 + "px";
  m.style.left = Math.max(8, r.left - 110) + "px";
}
document.addEventListener("click", (e) => {
  const m = $("fileMenu");
  if (!m.classList.contains("hidden") && !m.contains(e.target) && !e.target.classList.contains("fileMenuBtn"))
    m.classList.add("hidden");
});
$("menuRename").onclick = async () => {
  $("fileMenu").classList.add("hidden");
  if (!menuTarget) return;
  if (menuTarget.path === splitFile) closeSplit();
  const to = prompt("Rename / move to:", menuTarget.path);
  if (!to || to === menuTarget.path) return;
  const r = await fetch("/api/file/rename", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from: menuTarget.path, to })
  });
  const d = await r.json();
  if (d.error) {
    alert(d.error);
    return;
  }
  if (currentFile === menuTarget.path) {
    currentFile = to;
    $("currentFile").textContent = to;
    try {
      localStorage.removeItem(draftKey(menuTarget.path));
    } catch (e) {
    }
  }
  const ti = tabOrder.indexOf(menuTarget.path);
  if (ti >= 0) {
    tabOrder[ti] = to;
    if (tabStates.has(menuTarget.path)) {
      tabStates.set(to, tabStates.get(menuTarget.path));
      tabStates.delete(menuTarget.path);
    }
    if (tabDirty.has(menuTarget.path)) {
      tabDirty.set(to, tabDirty.get(menuTarget.path));
      tabDirty.delete(menuTarget.path);
    }
    renderTabs();
  }
  loadFiles();
};
$("menuDelete").onclick = async () => {
  $("fileMenu").classList.add("hidden");
  if (!menuTarget) return;
  if (menuTarget.path === splitFile) closeSplit();
  const what = menuTarget.type === "dir" ? "folder and everything in it" : "file";
  if (!confirm("Delete this " + what + "?\n" + menuTarget.path)) return;
  const r = await fetch("/api/file/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: menuTarget.path })
  });
  const d = await r.json();
  if (d.error) {
    alert(d.error);
    return;
  }
  if (currentFile === menuTarget.path) {
    currentFile = null;
    $("currentFile").textContent = "(no file open)";
    view.dispatch({ changes: {
      from: 0,
      to: view.state.doc.length,
      insert: ""
    } });
    setSaveState("");
  }
  const ti2 = tabOrder.indexOf(menuTarget.path);
  if (ti2 >= 0) {
    tabOrder.splice(ti2, 1);
    tabStates.delete(menuTarget.path);
    tabDirty.delete(menuTarget.path);
    renderTabs();
  }
  loadFiles();
};
var tabOrder = [];
var closedStack = [];
var tabStates = /* @__PURE__ */ new Map();
var tabDirty = /* @__PURE__ */ new Map();
function stashTab() {
  if (!currentFile) return;
  tabStates.set(currentFile, view.state);
  tabDirty.set(currentFile, dirty);
}
function renderTabs() {
  const bar = $("tabBar");
  bar.innerHTML = "";
  for (const p of tabOrder) {
    const t = document.createElement("div");
    t.className = "tab" + (p === currentFile ? " active" : "");
    const name = document.createElement("span");
    const isDirty = p === currentFile ? dirty : !!tabDirty.get(p);
    name.textContent = (isDirty ? "\u25CF " : "") + p.split("/").pop();
    name.title = p;
    name.onclick = () => {
      if (p === splitFile) {
        if (splitView) splitView.focus();
        return;
      }
      if (p !== currentFile) {
        stashTab();
        activateTab(p);
      }
    };
    name.setAttribute("tabindex", "0");
    name.setAttribute("role", "button");
    name.setAttribute(
      "aria-label",
      "Open tab " + p + (isDirty ? " (unsaved changes)" : "")
    );
    name.onkeydown = (e) => {
      if (a11yKeyActivates(e.key)) {
        e.preventDefault();
        name.click();
      }
    };
    const x = document.createElement("button");
    x.className = "tabClose";
    x.textContent = "\u2715";
    x.title = "Close tab";
    x.setAttribute(
      "aria-label",
      "Close tab " + p.split("/").pop()
    );
    x.onclick = (e) => {
      e.stopPropagation();
      closeTab(p);
    };
    t.oncontextmenu = (e) => {
      e.preventDefault();
      openCtxMenu("tab", { path: p }, e.clientX, e.clientY);
    };
    t.appendChild(name);
    t.appendChild(x);
    bar.appendChild(t);
  }
  saveSession();
}
function activateTab(path) {
  if (megaView) closeMegaViewer();
  currentFile = path;
  view.setState(tabStates.get(path));
  if (lazyPackNameFor(path)) {
    ensureLazyLang(path).then(() => {
      if (currentFile === path && lazyLangState.cache[lazyPackNameFor(path)]) {
        view.dispatch({ effects: langComp.reconfigure(
          langFor(path)
        ) });
      }
    });
  }
  if (pendingPos[path] != null) {
    const hp = pendingPos[path];
    delete pendingPos[path];
    try {
      view.dispatch({
        selection: { anchor: Math.min(
          hp,
          view.state.doc.length
        ) },
        scrollIntoView: true
      });
    } catch (e) {
    }
  }
  dirty = !!tabDirty.get(path);
  $("currentFile").textContent = path;
  setSaveState(dirty ? "unsaved changes" : "saved");
  renderTabs();
  loadFiles();
  noteRecentFile(path);
  updateCrumbs();
  updateLargeChip();
  refreshDiagnostics();
}
function closeTab(p) {
  const i = tabOrder.indexOf(p);
  if (i < 0) return;
  if (p === splitFile) closeSplit();
  const isDirty = p === currentFile ? dirty : !!tabDirty.get(p);
  if (isDirty && !confirm("Close " + p + " with unsaved changes?")) return;
  lspCloseFile(p);
  tabOrder.splice(i, 1);
  closedStack.push(p);
  tabStates.delete(p);
  tabDirty.delete(p);
  try {
    localStorage.removeItem(draftKey(p));
  } catch (e) {
  }
  if (p === currentFile) {
    currentFile = null;
    const next = tabOrder[Math.min(i, tabOrder.length - 1)];
    if (next) {
      activateTab(next);
      return;
    }
    dirty = false;
    view.setState(EditorState.create({
      doc: "",
      extensions: baseExtensions(null)
    }));
    updateLargeChip();
    $("currentFile").textContent = "no file open";
    setSaveState("");
    $("draftBar").classList.add("hidden");
  }
  renderTabs();
  loadFiles();
}
async function openFile(path, skipGuard) {
  watchChanged.delete(path);
  if (window.innerWidth <= 900) setDrawer(false);
  if (/\.(db|sqlite3?)$/i.test(path)) {
    openDbStudio(path);
    return;
  }
  if (megaView) closeMegaViewer();
  if (path === currentFile) return;
  if (path === splitFile) {
    if (splitView) splitView.focus();
    return;
  }
  stashTab();
  if (tabStates.has(path)) {
    activateTab(path);
    lspOpenFile(path, tabStates.get(path).doc.toString());
    maybeDataView(path, null);
    return;
  }
  const mst = await megaStat(path);
  if (mst && isMegaFileSize(mst.total)) {
    if (!skipGuard && !confirm(path + " is " + (mst.total / 1048576).toFixed(1) + " MB - too large to edit, so it will open in the read-only Mega File Viewer: one section at a time, the whole file is never loaded at once. Open it?")) return;
    openMegaViewer(path, mst.total);
    return;
  }
  const r = await fetch("/api/file?path=" + encodeURIComponent(path));
  const d = await r.json();
  if (d.error) {
    alert(d.error);
    return;
  }
  if (!skipGuard && d.content && isLargeFileSize(d.content.length) && !confirm(path + " is " + Math.round(d.content.length / 1024) + " KB - it will open in Large File Mode: editing stays fast, but syntax checks, LSP and autocomplete are off for this file. Open it anyway?")) return;
  await ensureLazyLang(path);
  tabOrder.push(path);
  tabStates.set(path, EditorState.create({
    doc: d.content,
    extensions: baseExtensions(path, isLargeFileSize(d.content.length))
  }));
  tabDirty.set(path, false);
  pairNoteOpened(path, d.content);
  activateTab(path);
  lspOpenFile(path, d.content);
  maybeDataView(path, d.content);
  checkDraft(path, d.content);
  checkQuiet();
}
var megaView = null;
async function megaStat(path) {
  try {
    const r = await fetch("/api/file/chunk?path=" + encodeURIComponent(path) + "&offset=0&length=0");
    const d = await r.json();
    return d && !d.error && typeof d.total === "number" ? d : null;
  } catch (e) {
    return null;
  }
}
async function megaLoad(offset, pushHistory) {
  if (!megaView) return;
  const path = megaView.path;
  let d;
  try {
    const r = await fetch("/api/file/chunk?path=" + encodeURIComponent(path) + "&offset=" + offset + "&length=" + MEGA_CHUNK_SIZE);
    d = await r.json();
  } catch (e) {
    d = { error: "chunk read failed" };
  }
  if (!megaView || megaView.path !== path) return;
  if (d.error) {
    alert(d.error);
    closeMegaViewer();
    return;
  }
  if (pushHistory && d.offset !== megaView.offset)
    megaView.history.push(megaView.offset);
  megaView.offset = d.offset;
  megaView.length = d.length;
  megaView.total = d.total;
  megaView.eof = !!d.eof;
  megaView.content = d.content;
  $("megaOut").textContent = d.content;
  $("megaOut").scrollTop = 0;
  $("megaFindState").textContent = "";
  megaRenderHead();
}
function megaRenderHead() {
  if (!megaView) return;
  $("megaName").textContent = megaView.path;
  $("megaMeta").textContent = (megaView.total / 1048576).toFixed(2) + " MB total";
  $("megaRange").textContent = megaRangeText(
    megaView.offset,
    megaView.length,
    megaView.total
  );
  $("megaPrev").disabled = megaView.history.length === 0 && megaView.offset === 0;
  $("megaNext").disabled = !!megaView.eof;
}
async function openMegaViewer(path, total) {
  megaView = {
    path,
    total,
    offset: 0,
    length: 0,
    eof: false,
    history: [],
    content: ""
  };
  $("megaPane").classList.remove("hidden");
  $("editorRow").classList.add("hidden");
  await megaLoad(0, false);
}
function closeMegaViewer() {
  megaView = null;
  const pane = $("megaPane");
  if (pane) pane.classList.add("hidden");
  const row = $("editorRow");
  if (row) row.classList.remove("hidden");
  const out = $("megaOut");
  if (out) out.textContent = "";
}
$("megaClose").onclick = () => closeMegaViewer();
$("megaStart").onclick = () => {
  if (!megaView) return;
  megaView.history = [];
  megaLoad(0, false);
};
$("megaEnd").onclick = () => {
  if (!megaView) return;
  megaLoad(megaPrevOffset(megaView.total), true);
};
$("megaNext").onclick = () => {
  if (!megaView || megaView.eof) return;
  megaLoad(megaNextOffset(megaView), true);
};
$("megaPrev").onclick = () => {
  if (!megaView) return;
  const prev = megaView.history.length ? megaView.history.pop() : megaPrevOffset(megaView.offset);
  megaLoad(prev, false);
};
$("megaFindBtn").onclick = () => {
  if (!megaView) return;
  const needle = $("megaFind").value;
  const at = megaFindInChunk(megaView.content, needle);
  $("megaFindState").textContent = !needle ? "" : at < 0 ? "Not in this chunk (search covers the loaded chunk only)" : "Found at character " + (at + 1) + " of this chunk (chunk-only search)";
};
var PAIR_TOKEN_KEY = "ghostide-pair-token:" + location.host;
function storedPairRole() {
  try {
    return localStorage.getItem(
      "ghostide-pair-role:" + location.host
    ) || "";
  } catch (e) {
    return "";
  }
}
function storedPairToken() {
  try {
    return localStorage.getItem(PAIR_TOKEN_KEY) || "";
  } catch (e) {
    return "";
  }
}
var _rawFetch = window.fetch.bind(window);
window.fetch = async function(input, init) {
  init = init || {};
  const headers = new Headers(
    init.headers || input && input.headers || {}
  );
  const tok = storedPairToken();
  if (tok && !headers.has("X-Pair-Token"))
    headers.set("X-Pair-Token", tok);
  init = Object.assign({}, init, { headers });
  let resp = await _rawFetch(input, init);
  if (resp.status === 401) {
    let need = false;
    try {
      const d = await resp.clone().json();
      need = d && d.error === "pairing required";
    } catch (e) {
    }
    if (need) {
      const code = prompt(
        "This GhostIDE host asks for a pairing code. It is shown in the pair panel on the host device."
      );
      if (code) {
        const jr = await _rawFetch("/api/pair/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: code.trim(),
            id: typeof pairId !== "undefined" ? pairId : "",
            name: "guest device"
          })
        });
        const jd = await jr.json().catch(() => null);
        if (jd && jd.token) {
          try {
            localStorage.setItem(PAIR_TOKEN_KEY, jd.token);
            localStorage.setItem(
              "ghostide-pair-role:" + location.host,
              jd.role || "editor"
            );
          } catch (e) {
          }
          headers.set("X-Pair-Token", jd.token);
          init = Object.assign(
            {},
            init,
            { headers }
          );
          resp = await _rawFetch(input, init);
        }
      }
    }
  }
  return resp;
};
function postJson(url, obj) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(obj)
  }).then((r) => r.json());
}
function getJson(url) {
  return fetch(url).then((r) => r.json());
}
var diagTimer = null;
var diagProblem = null;
function queueDiagnostics() {
  if (typeof view !== "undefined" && view.state && !diagnosticsAllowedForLength(view.state.doc.length, settings.diag)) {
    clearTimeout(diagTimer);
    return;
  }
  clearTimeout(diagTimer);
  diagTimer = setTimeout(refreshDiagnostics, 1200);
}
async function refreshDiagnostics() {
  const chip = $("diagChip");
  if (currentFile && typeof view !== "undefined" && view.state && !diagnosticsAllowedForLength(view.state.doc.length, settings.diag)) {
    diagProblem = null;
    syntaxDiags = [];
    if (chip) chip.classList.add("hidden");
    updateLargeChip();
    return;
  }
  if (!currentFile || settings.diag === false) {
    diagProblem = null;
    if (chip) chip.classList.add("hidden");
    return;
  }
  const path = currentFile;
  try {
    const d = await postJson("/api/check-content", {
      path,
      content: view.state.doc.toString()
    });
    if (path !== currentFile) return;
    syntaxDiags = [];
    if (d && d.ok === false && d.line) {
      const ln = Math.max(
        1,
        Math.min(d.line, view.state.doc.lines)
      );
      const line = view.state.doc.line(ln);
      syntaxDiags = [{
        from: line.from,
        to: line.to,
        severity: "error",
        message: d.message || "syntax problem"
      }];
    }
    applyDiagnostics();
  } catch (e) {
  }
}
var syntaxDiags = [];
var lspDiagsByPath = {};
var lspOpenPaths = /* @__PURE__ */ new Set();
var lspChangeTimer = null;
var LSP_EXTS = {
  ".py": "python",
  ".js": "typescript",
  ".mjs": "typescript",
  ".cjs": "typescript",
  ".jsx": "typescript",
  ".ts": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".tsx": "typescript"
};
var LSP_KINDS = {
  1: "text",
  2: "method",
  3: "function",
  4: "function",
  5: "property",
  6: "variable",
  7: "class",
  8: "interface",
  9: "namespace",
  10: "property",
  11: "variable",
  13: "variable",
  14: "keyword",
  15: "snippet",
  17: "file",
  18: "text",
  21: "variable",
  22: "class"
};
var LSP_SEVERITIES = {
  1: "error",
  2: "warning",
  3: "info",
  4: "hint"
};
function lspLangFor(path) {
  const m = /\.(\w+)$/.exec(path || "");
  return m ? LSP_EXTS["." + m[1].toLowerCase()] || null : null;
}
function lspEnabled() {
  return settings.lsp !== false;
}
function applyDiagnostics() {
  const chip = $("diagChip");
  if (!currentFile) return;
  if (settings.diag === false) {
    view.dispatch(setDiagnostics(view.state, []));
    diagProblem = null;
    if (chip) chip.classList.add("hidden");
    return;
  }
  const doc = view.state.doc;
  const out = syntaxDiags.slice();
  for (const d of lspDiagsByPath[currentFile] || []) {
    try {
      const s = d.range.start, e = d.range.end;
      const sl = Math.min(
        Math.max(1, s.line + 1),
        doc.lines
      );
      const el = Math.min(
        Math.max(1, e.line + 1),
        doc.lines
      );
      const from = Math.min(
        doc.line(sl).from + s.character,
        doc.line(sl).to
      );
      const to = Math.max(from, Math.min(
        doc.line(el).from + e.character,
        doc.line(el).to
      ));
      out.push({
        from,
        to,
        severity: LSP_SEVERITIES[d.severity] || "error",
        message: (d.source ? d.source + ": " : "") + (d.message || "problem")
      });
    } catch (err) {
    }
  }
  view.dispatch(setDiagnostics(view.state, out));
  if (chip) {
    if (out.length) {
      const first = out[0];
      const ln = doc.lineAt(
        Math.min(first.from, doc.length)
      ).number;
      diagProblem = { line: ln, message: first.message };
      chip.textContent = out.length > 1 ? "\u26A0 " + out.length + " problems" : "\u26A0 line " + ln;
      chip.title = first.message;
      chip.classList.remove("hidden");
    } else {
      diagProblem = null;
      chip.classList.add("hidden");
    }
  }
}
async function lspOpenFile(path, content) {
  if (!lspEnabled() || !lspLangFor(path) || lspOpenPaths.has(path)) return;
  if (content != null && !lspAllowedForLength(content.length)) return;
  lspOpenPaths.add(path);
  try {
    await postJson(
      "/api/lsp/open",
      { path, content }
    );
    lspFetchDiagnostics(path);
  } catch (e) {
  }
  lspRefreshStatus();
}
function queueLspChange() {
  if (!lspEnabled() || !currentFile || !lspOpenPaths.has(currentFile)) return;
  if (typeof view !== "undefined" && view.state && !lspAllowedForLength(view.state.doc.length)) return;
  clearTimeout(lspChangeTimer);
  lspChangeTimer = setTimeout(async () => {
    const path = currentFile;
    if (!path || !lspOpenPaths.has(path)) return;
    try {
      await postJson("/api/lsp/change", {
        path,
        content: view.state.doc.toString()
      });
    } catch (e) {
    }
    setTimeout(() => lspFetchDiagnostics(path), 500);
  }, 900);
}
async function lspFetchDiagnostics(path) {
  if (!lspEnabled() || !lspLangFor(path)) return;
  try {
    const d = await getJson("/api/lsp/diagnostics?path=" + encodeURIComponent(path));
    if (d && d.files) {
      lspDiagsByPath[path] = d.files[path] || [];
      if (path === currentFile) applyDiagnostics();
    }
  } catch (e) {
  }
}
function lspDidSave(path) {
  if (lspEnabled() && lspOpenPaths.has(path))
    postJson("/api/lsp/save", { path }).catch(() => {
    });
}
function lspCloseFile(path) {
  if (!lspOpenPaths.has(path)) return;
  lspOpenPaths.delete(path);
  delete lspDiagsByPath[path];
  postJson("/api/lsp/close", { path }).catch(() => {
  });
}
setInterval(() => {
  if (currentFile && lspOpenPaths.has(currentFile))
    lspFetchDiagnostics(currentFile);
}, 3e3);
function lspWordAt(doc, pos) {
  const line = doc.lineAt(pos);
  const text = line.text;
  let a = pos - line.from, b = a;
  while (a > 0 && /[\w$]/.test(text[a - 1])) a--;
  while (b < text.length && /[\w$]/.test(text[b])) b++;
  return { from: line.from + a, to: line.from + b };
}
function lspHoverExt() {
  return hoverTooltip(async (viewArg, pos) => {
    if (!lspEnabled() || !currentFile || !lspLangFor(currentFile)) return null;
    if (!lspAllowedForLength(viewArg.state.doc.length)) return null;
    const path = currentFile;
    const line = viewArg.state.doc.lineAt(pos);
    try {
      const d = await postJson("/api/lsp/hover", {
        path,
        line: line.number - 1,
        character: pos - line.from
      });
      if (!d || !d.result || path !== currentFile)
        return null;
      const c = d.result.contents;
      let text = "";
      if (typeof c === "string") text = c;
      else if (Array.isArray(c))
        text = c.map((x) => typeof x === "string" ? x : x && x.value || "").join("\n");
      else if (c && c.value) text = c.value;
      if (!text.trim()) return null;
      const word = lspWordAt(viewArg.state.doc, pos);
      return {
        pos,
        end: word.to,
        above: true,
        create() {
          const dom = document.createElement("div");
          dom.className = "lsp-hover";
          dom.textContent = text.slice(0, 2e3);
          return { dom };
        }
      };
    } catch (e) {
      return null;
    }
  }, { hoverTime: 600 });
}
function lspCompletionExt() {
  return autocompletion({
    override: [lspCompletionSource],
    maxRenderedOptions: 40
  });
}
async function lspCompletionSource(context) {
  if (!lspEnabled() || !currentFile || !lspLangFor(currentFile)) return null;
  if (!lspAllowedForLength(context.state.doc.length)) return null;
  const word = context.matchBefore(/[\w$]+/);
  if (!context.explicit && !word) return null;
  const path = currentFile;
  const line = context.state.doc.lineAt(context.pos);
  try {
    const d = await postJson("/api/lsp/completion", {
      path,
      line: line.number - 1,
      character: context.pos - line.from
    });
    if (!d || !d.result || path !== currentFile)
      return null;
    const items = Array.isArray(d.result) ? d.result : d.result.items || [];
    const options = [];
    for (const it of items.slice(0, 200)) {
      if (!it || !it.label) continue;
      const opt = {
        label: String(it.label),
        type: LSP_KINDS[it.kind] || "text"
      };
      if (it.detail)
        opt.detail = String(it.detail).slice(0, 80);
      const insert = it.textEdit && it.textEdit.newText || it.insertText || it.label;
      if (insert !== it.label) opt.apply = String(insert);
      options.push(opt);
    }
    if (!options.length) return null;
    return {
      from: word ? word.from : context.pos,
      options,
      validFor: /^[\w$]*$/
    };
  } catch (e) {
    return null;
  }
}
function lspJumpTo(loc) {
  const doc = view.state.doc;
  const ln = Math.min(
    Math.max(1, loc.line + 1),
    doc.lines
  );
  const lineObj = doc.line(ln);
  const anchor = Math.min(
    lineObj.from + (loc.character || 0),
    lineObj.to
  );
  view.dispatch({
    selection: { anchor },
    scrollIntoView: true
  });
  view.focus();
}
async function lspGoToDefinition(viewArg) {
  if (!lspEnabled() || !currentFile || !lspLangFor(currentFile)) return;
  if (!lspAllowedForLength(viewArg.state.doc.length)) return;
  const path = currentFile;
  const pos = viewArg.state.selection.main.head;
  const line = viewArg.state.doc.lineAt(pos);
  try {
    const d = await postJson("/api/lsp/definition", {
      path,
      line: line.number - 1,
      character: pos - line.from
    });
    const locs = d && d.locations || [];
    if (!locs.length) {
      setSaveState("no definition found");
      return;
    }
    const loc = locs[0];
    if (loc.path === path) lspJumpTo(loc);
    else {
      await openFile(loc.path);
      lspJumpTo(loc);
    }
  } catch (e) {
  }
}
async function lspRefreshStatus() {
  const chip = $("lspChip");
  if (!chip) return;
  if (!lspEnabled()) {
    chip.classList.add("hidden");
    return;
  }
  try {
    const d = await getJson("/api/lsp/status");
    const parts = [];
    let label = "LSP";
    for (const key of ["python", "typescript"]) {
      const s = d.servers && d.servers[key];
      if (!s) continue;
      parts.push(s.server + ": " + s.state + (s.detail ? " (" + s.detail + ")" : ""));
      if (s.state === "ready") label = "LSP \u2713";
      else if (s.state === "installing" && label === "LSP") label = "LSP installing\u2026";
      else if ((s.state === "crashed" || s.state === "install-failed") && label !== "LSP installing\u2026")
        label = "LSP \u26A0";
    }
    chip.textContent = label;
    chip.title = "Language servers\n" + parts.join("\n") + "\nClick to install or restart a server that needs it.";
    chip.classList.remove("hidden");
  } catch (e) {
    chip.classList.add("hidden");
  }
}
async function lspChipAction() {
  try {
    const d = await getJson("/api/lsp/status");
    for (const key of ["python", "typescript"]) {
      const s = d.servers && d.servers[key];
      if (!s) continue;
      if (s.state === "not-installed" || s.state === "install-failed")
        await postJson(
          "/api/lsp/install",
          { language: key }
        );
      else if (s.state === "crashed")
        await postJson(
          "/api/lsp/restart",
          { language: key }
        );
    }
  } catch (e) {
  }
  setTimeout(lspRefreshStatus, 600);
}
setInterval(lspRefreshStatus, 1e4);
async function saveFile() {
  if (!currentFile) return;
  if (settings.trimOnSave) {
    const doc = view.state.doc.toString();
    const trimmed = doc.split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").replace(/\n*$/, "\n");
    if (trimmed !== doc) {
      accepting = true;
      view.dispatch({ changes: {
        from: 0,
        to: view.state.doc.length,
        insert: trimmed
      } });
      accepting = false;
    }
  }
  if (await pairGuardSave()) return;
  await fetch("/api/file", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: currentFile,
      content: view.state.doc.toString()
    })
  });
  pairNoteSaved();
  lspDidSave(currentFile);
  dirty = false;
  tabDirty.set(currentFile, false);
  renderTabs();
  try {
    localStorage.removeItem(draftKey(currentFile));
  } catch (e) {
  }
  setSaveState("saved \u2713 " + (/* @__PURE__ */ new Date()).toLocaleTimeString());
  refreshDiagnostics();
  if (settings.formatOnSave) {
    const d = await postJson("/api/format", { path: currentFile });
    if (d.formatted) {
      const r = await fetch("/api/file?path=" + encodeURIComponent(currentFile));
      const fd = await r.json();
      if (!fd.error && fd.content !== view.state.doc.toString()) {
        const pos = Math.min(
          view.state.selection.main.head,
          fd.content.length
        );
        accepting = true;
        view.dispatch({
          changes: {
            from: 0,
            to: view.state.doc.length,
            insert: fd.content
          },
          selection: { anchor: pos }
        });
        accepting = false;
        dirty = false;
        tabDirty.set(currentFile, false);
        tabStates.set(currentFile, view.state);
        renderTabs();
        try {
          localStorage.removeItem(draftKey(currentFile));
        } catch (e) {
        }
      }
      setSaveState("saved + formatted \u2713 " + (d.tool || "external tool") + " " + (/* @__PURE__ */ new Date()).toLocaleTimeString());
    } else {
      const curText = view.state.doc.toString();
      const res = ghostFormatText(
        currentFile,
        curText,
        settings.indent
      );
      if (res.ok && res.text !== curText) {
        const pos = Math.min(
          view.state.selection.main.head,
          res.text.length
        );
        accepting = true;
        view.dispatch({
          changes: {
            from: 0,
            to: view.state.doc.length,
            insert: res.text
          },
          selection: { anchor: pos }
        });
        accepting = false;
        await fetch("/api/file", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            path: currentFile,
            content: res.text
          })
        });
        dirty = false;
        tabDirty.set(currentFile, false);
        tabStates.set(currentFile, view.state);
        renderTabs();
        try {
          localStorage.removeItem(draftKey(currentFile));
        } catch (e) {
        }
        setSaveState("saved + formatted \u2713 " + BUILTIN_FORMAT_TOOL + " " + (/* @__PURE__ */ new Date()).toLocaleTimeString());
      }
    }
  }
  refreshTodoChip();
  checkQuiet();
  maybeRunTestsOnSave(currentFile);
}
$("saveBtn").onclick = saveFile;
$("newFileBtn").onclick = async () => {
  const name = prompt(
    "New file name (e.g. notes.py, src/app.js).\nEnd with / to create a folder instead:"
  );
  if (!name) return;
  if (name.endsWith("/")) {
    const r2 = await fetch("/api/dir", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: name.slice(0, -1) })
    });
    const d2 = await r2.json();
    if (d2.error) {
      alert(d2.error);
      return;
    }
    loadFiles();
    return;
  }
  const r = await fetch("/api/file", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: name, content: "" })
  });
  const d = await r.json();
  if (d.error) {
    alert(d.error);
    return;
  }
  await loadFiles();
  openFile(name);
};
$("draftRestore").onclick = () => {
  if (!pendingDraft) return;
  view.dispatch({ changes: {
    from: 0,
    to: view.state.doc.length,
    insert: pendingDraft.content
  } });
  dirty = true;
  setSaveState("unsaved changes (draft restored)");
  pendingDraft = null;
  $("draftBar").classList.add("hidden");
};
$("draftDiscard").onclick = () => {
  if (currentFile) {
    try {
      localStorage.removeItem(draftKey(currentFile));
    } catch (e) {
    }
  }
  pendingDraft = null;
  $("draftBar").classList.add("hidden");
};
$("acceptChip").onclick = () => acceptGhost(view);
$("settingsBtn").onclick = () => {
  $("settingsPanel").classList.toggle("hidden");
  refreshModelDl();
  refreshLlamaDl();
  refreshEmbedDl();
  refreshTrustUI(false);
  refreshUpdateFlow();
};
$("settingsClose").onclick = () => $("settingsPanel").classList.add("hidden");
{
  const tempEl = $("setTemp");
  tempEl.value = settings.temperature;
  $("setTempVal").textContent = settings.temperature;
  tempEl.oninput = () => {
    settings.temperature = parseFloat(tempEl.value);
    $("setTempVal").textContent = tempEl.value;
    saveSettings();
  };
  $("setAuto").checked = settings.autocomplete;
  $("setAuto").onchange = (e) => {
    settings.autocomplete = e.target.checked;
    saveSettings();
  };
  $("setTokens").value = settings.infillTokens;
  $("setTokens").onchange = (e) => {
    const n = parseInt(e.target.value, 10);
    if (n >= 16 && n <= 256) {
      settings.infillTokens = n;
      saveSettings();
    }
  };
  $("setFormat").checked = settings.formatOnSave;
  $("setFormat").onchange = (e) => {
    settings.formatOnSave = e.target.checked;
    saveSettings();
  };
}
$("ctxMode").value = settings.ctxMode;
$("ctxMode").onchange = (e) => {
  settings.ctxMode = e.target.value;
  saveSettings();
};
$("modelSwitch").onclick = async () => {
  const p = $("modelPath").value.trim();
  if (!p) {
    alert("Paste a model file path first.");
    return;
  }
  const d = await postJson("/api/model/switch", { path: p });
  if (d.error) {
    alert(d.error);
    return;
  }
  $("modelPath").value = "";
  alert("Model switched to " + d.modelName + " - use Start model to load it.");
  pollHealth();
};
$("setUpdateBtn").onclick = async () => {
  if (apkUpdateOnAndroid()) {
    await apkUpdateManualCheck();
    return;
  }
  const out = $("setUpdateOut");
  out.textContent = "checking\u2026";
  try {
    const r = await fetch("/api/update/check");
    const d = await r.json();
    if (d.current)
      $("setVersion").textContent = "v" + d.current;
    if (!d.ok) {
      out.textContent = d.note || d.error || "check failed";
      return;
    }
    out.innerHTML = "";
    out.appendChild(document.createTextNode(
      d.updateAvailable ? "Update available: v" + d.latest + ". " : "You are up to date. "
    ));
    if (d.updateAvailable && d.url && /^https?:\/\//i.test(d.url)) {
      const a = document.createElement("a");
      a.href = d.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = "Get it";
      out.appendChild(a);
      out.appendChild(document.createTextNode(
        " (updates are never installed automatically)"
      ));
    }
  } catch (e) {
    out.textContent = "check failed (offline?)";
  }
};
var trustState = null;
async function refreshTrustUI(promptIfNeeded) {
  try {
    const r = await fetch("/api/trust");
    const d = await r.json();
    if (!d || typeof d.trusted !== "boolean") {
      trustState = null;
      $("trustPill").classList.add("hidden");
      $("trustBanner").classList.add("hidden");
      return;
    }
    trustState = d;
    const pill = $("trustPill");
    const banner = $("trustBanner");
    if (d.trusted) {
      pill.classList.add("hidden");
      banner.classList.add("hidden");
    } else {
      pill.classList.remove("hidden");
      if (promptIfNeeded && d.decision === null)
        banner.classList.remove("hidden");
    }
    const info = $("setTrustInfo");
    if (info) info.textContent = d.trusted ? "trusted (agent, terminal and MCP tools are on)" : "not trusted: agent actions, terminal and MCP tools are off for this folder";
    const tbtn = $("setTrustBtn");
    if (tbtn) tbtn.classList.toggle("hidden", !!d.trusted);
  } catch (e) {
  }
  refreshInstrUI();
}
async function refreshInstrUI() {
  try {
    const r = await fetch("/api/instructions");
    const d = await r.json();
    const info = $("setInstrInfo");
    if (!info) return;
    if (d && d.files && d.files.length)
      info.textContent = d.files.map(
        (f) => f.rel + " (" + f.chars + " chars, in the agent's system context)"
      ).join(", ");
    else
      info.textContent = "none (no AGENTS.md in this workspace)";
  } catch (e) {
  }
}
async function setTrust(trusted) {
  try {
    await postJson("/api/trust", { trusted });
  } catch (e) {
  }
  $("trustBanner").classList.add("hidden");
  refreshTrustUI(false);
}
$("trustNowBtn").onclick = () => setTrust(true);
$("trustLaterBtn").onclick = () => setTrust(false);
$("trustPill").onclick = () => $("trustBanner").classList.remove("hidden");
$("setTrustBtn").onclick = () => setTrust(true);
async function refreshUpdateFlow() {
  const row = $("setUpdFlowRow");
  try {
    const r = await fetch("/api/update/status");
    const d = await r.json();
    if (!d || d.mode !== "packaged") {
      if (row) row.classList.add("hidden");
      return;
    }
    if (row) row.classList.remove("hidden");
    const out = $("setUpdFlowOut");
    const dl = d.download || {};
    let txt = "v" + d.current + ". ";
    if (d.pendingApply)
      txt += "Update v" + (d.staged ? d.staged.version : "") + " is staged: restart GhostIDE to apply it. ";
    else if (d.staged)
      txt += "v" + d.staged.version + " downloaded and verified, ready to apply on restart. ";
    else if (dl.state === "downloading")
      txt += "downloading v" + dl.version + "\u2026 " + Math.round(100 * (dl.done || 0) / (dl.total || 1)) + "% ";
    else if (dl.state === "verifying")
      txt += "verifying the download checksum\u2026 ";
    else if (dl.state === "error")
      txt += "last download failed: " + dl.error + " ";
    else if (d.lastCheck && d.lastCheck.updateAvailable)
      txt += "v" + d.lastCheck.latest + " is available. ";
    else if (d.lastResult)
      txt += "(" + d.lastResult + ") ";
    else
      txt += "No update staged. ";
    if (d.backupAvailable)
      txt += "A previous version is kept for rollback.";
    out.textContent = txt;
    $("setUpdApplyBtn").disabled = !d.staged || !!d.pendingApply;
    $("setUpdRollbackBtn").disabled = !d.backupAvailable;
    $("setUpdAutoChk").checked = !d.settings || d.settings.checkOnLaunch !== false;
  } catch (e) {
    if (row) row.classList.add("hidden");
  }
}
$("setUpdDownloadBtn").onclick = async () => {
  try {
    await postJson("/api/update/download", {});
  } catch (e) {
  }
  refreshUpdateFlow();
  setTimeout(refreshUpdateFlow, 1500);
  setTimeout(refreshUpdateFlow, 5e3);
};
$("setUpdApplyBtn").onclick = async () => {
  try {
    await postJson("/api/update/apply", {});
    $("setUpdFlowOut").textContent = "Staged. Restart GhostIDE to apply the update.";
  } catch (e) {
  }
  refreshUpdateFlow();
};
$("setUpdRollbackBtn").onclick = async () => {
  try {
    await postJson("/api/update/rollback", {});
    $("setUpdFlowOut").textContent = "Rollback staged. Restart GhostIDE to go back.";
  } catch (e) {
  }
  refreshUpdateFlow();
};
$("setUpdAutoChk").onchange = async (e) => {
  try {
    await postJson(
      "/api/update/settings",
      { checkOnLaunch: !!e.target.checked }
    );
  } catch (e2) {
  }
};
setTimeout(
  () => {
    refreshTrustUI(true);
    refreshUpdateFlow();
  },
  1200
);
var modelDlTimer = null;
async function refreshModelDl() {
  try {
    const r = await fetch("/api/model/download");
    const d = await r.json();
    const out = $("setModelDlOut");
    const btn = $("setModelDlBtn");
    if (d.note) {
      out.textContent = d.note;
      btn.classList.add("hidden");
      return;
    }
    btn.classList.remove("hidden");
    if (d.downloaded) {
      out.textContent = "downloaded \u2713 (" + d.path + ")";
      btn.textContent = "Download again";
    } else if (d.state === "downloading") {
      out.textContent = "downloading\u2026 " + Math.round(100 * (d.done || 0) / (d.total || 1)) + "% of 4.7 GB";
      btn.textContent = "Downloading\u2026";
    } else if (d.state === "verifying") {
      out.textContent = "verifying checksum\u2026";
      btn.textContent = "Verifying\u2026";
    } else if (d.state === "error") {
      out.textContent = "error: " + d.error;
      btn.textContent = "Retry download";
    } else {
      out.textContent = "not downloaded (goes to " + d.modelsDir + ")";
      btn.textContent = "Download 7B model";
    }
    if (d.state === "downloading" || d.state === "verifying") {
      if (!modelDlTimer)
        modelDlTimer = setInterval(refreshModelDl, 2e3);
    } else if (modelDlTimer) {
      clearInterval(modelDlTimer);
      modelDlTimer = null;
    }
  } catch (e) {
  }
}
$("setModelDlBtn").onclick = async () => {
  const d = await postJson("/api/model/download", { id: "7b" });
  if (d.error) {
    alert(d.error);
    return;
  }
  refreshModelDl();
};
var llamaDlTimer = null;
async function refreshLlamaDl() {
  try {
    const r = await fetch("/api/llama/download");
    const d = await r.json();
    const out = $("setLlamaDlOut");
    const btn = $("setLlamaDlBtn");
    if (d.present) {
      out.textContent = "ready \u2713 (" + d.path + ")";
      btn.classList.add("hidden");
    } else if (d.state === "downloading") {
      btn.classList.remove("hidden");
      out.textContent = "downloading\u2026 " + Math.round(100 * (d.done || 0) / (d.total || 1)) + "% of " + Math.round((d.bytes || 0) / 1048576) + " MB";
      btn.textContent = "Downloading\u2026";
    } else if (d.state === "verifying") {
      btn.classList.remove("hidden");
      out.textContent = "verifying checksum\u2026";
      btn.textContent = "Verifying\u2026";
    } else if (d.state === "error") {
      btn.classList.remove("hidden");
      out.textContent = "error: " + d.error;
      btn.textContent = "Retry download";
    } else {
      btn.classList.remove("hidden");
      out.textContent = "not downloaded yet - the editor works without it; the AI waits for this one-time download (goes to " + d.path + ")";
      btn.textContent = "Download llama.cpp";
    }
    if (d.state === "downloading" || d.state === "verifying") {
      if (!llamaDlTimer)
        llamaDlTimer = setInterval(refreshLlamaDl, 2e3);
    } else if (llamaDlTimer) {
      clearInterval(llamaDlTimer);
      llamaDlTimer = null;
    }
  } catch (e) {
  }
}
$("setLlamaDlBtn").onclick = async () => {
  const d = await postJson("/api/llama/download", {});
  if (d.error) {
    alert(d.error);
    return;
  }
  refreshLlamaDl();
};
var embedDlTimer = null;
async function refreshEmbedDl() {
  try {
    const r = await fetch("/api/embed/download");
    const d = await r.json();
    const out = $("setEmbedDlOut");
    const btn = $("setEmbedDlBtn");
    if (d.downloaded) {
      out.textContent = "downloaded \u2713 (" + d.path + ")";
      btn.textContent = "Download again";
    } else if (d.state === "downloading") {
      out.textContent = "downloading\u2026 " + Math.round(100 * (d.done || 0) / (d.total || 1)) + "% of about 139 MB";
      btn.textContent = "Downloading\u2026";
    } else if (d.state === "verifying") {
      out.textContent = "verifying checksum\u2026";
      btn.textContent = "Verifying\u2026";
    } else if (d.state === "error") {
      out.textContent = "error: " + d.error;
      btn.textContent = "Retry download";
    } else {
      out.textContent = "not downloaded (goes to " + d.modelsDir + ")";
      btn.textContent = "Download embedding model";
    }
    if (d.state === "downloading" || d.state === "verifying") {
      if (!embedDlTimer)
        embedDlTimer = setInterval(refreshEmbedDl, 2e3);
    } else if (embedDlTimer) {
      clearInterval(embedDlTimer);
      embedDlTimer = null;
    }
  } catch (e) {
  }
}
$("setEmbedDlBtn").onclick = async () => {
  const d = await postJson("/api/embed/download", {});
  if (d.error) {
    alert(d.error);
    return;
  }
  refreshEmbedDl();
};
$("setEmbedBuildBtn").onclick = async () => {
  const d = await postJson("/api/embed/build", {});
  if (d.error) {
    alert(d.error);
    return;
  }
  alert("Neural index build started. Progress shows in the Find panel's Neural mode and in Settings.");
};
var modelsStoreTimer = null;
function fmtGB(bytes) {
  if (bytes === null || bytes === void 0) return "?";
  if (bytes >= 1e9) return (bytes / 1e9).toFixed(1) + " GB";
  if (bytes >= 1e6) return Math.round(bytes / 1e6) + " MB";
  return Math.max(1, Math.round(bytes / 1e3)) + " KB";
}
function fitText(fit) {
  if (fit === "fits") return "Fits this machine";
  if (fit === "tight") return "Tight on this machine";
  if (fit === "too-big") return "Too big for this machine";
  return "Fit on this machine is unknown";
}
function msNote(box, text) {
  const d = document.createElement("div");
  d.className = "dim";
  d.textContent = text;
  box.appendChild(d);
  return d;
}
function msBtn(label, fn) {
  const b = document.createElement("button");
  b.className = "ghostbtn";
  b.textContent = label;
  b.onclick = fn;
  return b;
}
function msBar(box, percent) {
  const bar = document.createElement("div");
  bar.className = "modelbar";
  const fill = document.createElement("div");
  fill.className = "modelbarfill";
  fill.style.width = Math.max(0, Math.min(100, percent)) + "%";
  bar.appendChild(fill);
  box.appendChild(bar);
}
async function msPost(path, body) {
  try {
    return await postJson(path, body || {});
  } catch (e) {
    return { error: "could not reach the server" };
  }
}
async function openModelsPanel() {
  hideTools();
  $("settingsPanel").classList.add("hidden");
  $("todoTitle").textContent = "Model store";
  $("todoResults").textContent = "Loading the model store\u2026";
  $("todoPanel").classList.remove("hidden");
  await renderModelsStore();
}
var toolModelsBtn = $("toolModels");
if (toolModelsBtn)
  toolModelsBtn.onclick = () => {
    openModelsPanel();
  };
$("modelStoreBtn").onclick = () => {
  openModelsPanel();
};
function modelStoreCard(box, m) {
  const card = document.createElement("div");
  card.className = "modelcard";
  const title = document.createElement("div");
  title.className = "mc-title";
  title.appendChild(document.createTextNode(m.name));
  const badges = [];
  if (m.recommended) badges.push("Recommended for this machine");
  if (m.active) badges.push("Active chat model");
  if (m.kind === "imported") badges.push("Imported by you");
  for (const t of badges) {
    const s = document.createElement("span");
    s.className = "mc-badge";
    s.textContent = t;
    title.appendChild(s);
  }
  card.appendChild(title);
  const bits = [];
  if (m.role === "embedding") bits.push("Embedding model");
  if (m.params) bits.push(m.params);
  if (m.quant) bits.push(m.quant);
  bits.push(fmtGB(m.bytes) + " download");
  if (m.ramGB)
    bits.push("about " + m.ramGB + " GB of RAM to run (estimate)");
  msNote(card, bits.join(" \xB7 "));
  if (m.blurb) msNote(card, m.blurb);
  if (m.role === "chat" || m.role === "embedding")
    msNote(card, fitText(m.fit) + ".");
  const actions = document.createElement("div");
  actions.className = "mc-actions";
  card.appendChild(actions);
  const dl = m.download;
  const rerender = () => {
    renderModelsStore();
  };
  if (dl && dl.state === "downloading") {
    msBar(card, dl.percent);
    msNote(card, "Downloading\u2026 " + Math.round(dl.percent) + "% \xB7 " + fmtGB(dl.done) + " of " + fmtGB(dl.total));
    actions.appendChild(msBtn("Pause", async () => {
      await msPost("/api/models/pause", { id: m.id });
      rerender();
    }));
    actions.appendChild(msBtn("Cancel", async () => {
      await msPost("/api/models/cancel", { id: m.id });
      rerender();
    }));
  } else if (dl && dl.state === "paused") {
    msBar(card, dl.percent);
    msNote(card, "Paused at " + Math.round(dl.percent) + "%. The partial file is kept; Download resumes where it left off.");
    actions.appendChild(msBtn("Resume download", async () => {
      await msPost("/api/models/download", { id: m.id });
      rerender();
    }));
    actions.appendChild(msBtn("Cancel", async () => {
      await msPost("/api/models/cancel", { id: m.id });
      rerender();
    }));
  } else if (dl && dl.state === "verifying") {
    msNote(card, "Verifying the download checksum\u2026");
  } else if (dl && dl.state === "error") {
    msNote(card, "Download error: " + (dl.error || "unknown"));
    actions.appendChild(msBtn("Download again", async () => {
      await msPost("/api/models/download", { id: m.id });
      rerender();
    }));
  }
  if (m.installed) {
    if (m.role === "chat" && !m.active)
      actions.appendChild(msBtn("Use as chat model", async () => {
        const d = await msPost(
          "/api/models/active",
          { id: m.id }
        );
        if (d.error) {
          alert(d.error);
          return;
        }
        pollHealth();
        refreshChatModels();
        rerender();
      }));
    if (m.role === "embedding")
      actions.appendChild(msBtn("Build neural index", async () => {
        const d = await msPost("/api/embed/build", {});
        if (d.error) {
          alert(d.error);
          return;
        }
        alert("Neural index build started. Progress shows in the Find panel's Neural mode.");
      }));
    actions.appendChild(msBtn("Delete", async () => {
      let d = await msPost(
        "/api/models/delete",
        { id: m.id }
      );
      if (d && d.code === "model-loaded") {
        if (!confirm("This model is loaded and running. Stop it and delete the file?"))
          return;
        d = await msPost(
          "/api/models/delete",
          { id: m.id, stop: true }
        );
      }
      if (d && d.error) {
        alert(d.error);
        return;
      }
      pollHealth();
      rerender();
    }));
  } else if (!dl || dl.state !== "downloading" && dl.state !== "paused" && dl.state !== "verifying") {
    actions.appendChild(msBtn("Download", async () => {
      const d = await msPost(
        "/api/models/download",
        { id: m.id }
      );
      if (d && d.error) {
        alert(d.error);
        return;
      }
      rerender();
    }));
  }
  box.appendChild(card);
}
async function renderModelsStore() {
  const box = $("todoResults");
  if (!box || $("todoTitle").textContent !== "Model store")
    return;
  if (phoneGuardOnAndroid()) {
    box.textContent = "";
    msNote(box, "On the phone, models live in the native Models store: open the app menu, then Models. That screen shows this phone's RAM and free storage, which model is recommended for it, and the downloads, with a heat and battery warning before a download starts.");
    return;
  }
  let d;
  try {
    d = await (await fetch("/api/models/store")).json();
  } catch (e) {
    box.textContent = "Could not reach the server.";
    return;
  }
  if (d.error) {
    box.textContent = d.error;
    return;
  }
  const typed = {};
  for (const el of box.querySelectorAll("input[data-ms]"))
    typed[el.getAttribute("data-ms")] = el.value;
  box.textContent = "";
  const ram = d.machine && d.machine.ramGB;
  msNote(box, ram ? "This machine has about " + ram.toFixed(1) + " GB of RAM. Fit marks are guidance from the estimates on each card; nothing is blocked by them." : "This machine's RAM could not be read, so no fit guidance is shown.");
  if (d.disk)
    msNote(box, "Models on disk: " + fmtGB(d.disk.modelsBytes) + (d.disk.freeBytes !== null && d.disk.freeBytes !== void 0 ? " \xB7 free space where models live: " + fmtGB(d.disk.freeBytes) : "") + " \xB7 folder: " + d.disk.modelsDir);
  for (const m of d.models || [])
    modelStoreCard(box, m);
  const ih = document.createElement("h4");
  ih.textContent = "Add your own GGUF";
  box.appendChild(ih);
  msNote(box, "Import a GGUF file from this machine or from a web address. GhostIDE checks the file starts with the GGUF header and records its SHA-256. Imported models are labelled Imported by you; where a file came from is not verified by GhostIDE.");
  const nameIn = document.createElement("input");
  nameIn.type = "text";
  nameIn.placeholder = "display name (optional)";
  nameIn.setAttribute("data-ms", "name");
  nameIn.value = typed.name || "";
  box.appendChild(nameIn);
  const pathIn = document.createElement("input");
  pathIn.type = "text";
  pathIn.placeholder = "/path/to/model.gguf";
  pathIn.setAttribute("data-ms", "path");
  pathIn.value = typed.path || "";
  box.appendChild(pathIn);
  const prow = document.createElement("div");
  prow.className = "mc-actions";
  prow.appendChild(msBtn("Import file", async () => {
    const dd = await msPost(
      "/api/models/import",
      {
        path: pathIn.value.trim(),
        name: nameIn.value.trim()
      }
    );
    if (dd.error) {
      alert(dd.error);
      return;
    }
    renderModelsStore();
  }));
  box.appendChild(prow);
  const urlIn = document.createElement("input");
  urlIn.type = "text";
  urlIn.placeholder = "https://example.com/model.gguf";
  urlIn.setAttribute("data-ms", "url");
  urlIn.value = typed.url || "";
  box.appendChild(urlIn);
  const urow = document.createElement("div");
  urow.className = "mc-actions";
  urow.appendChild(msBtn("Import from address", async () => {
    const dd = await msPost(
      "/api/models/import",
      {
        url: urlIn.value.trim(),
        name: nameIn.value.trim()
      }
    );
    if (dd.error) {
      alert(dd.error);
      return;
    }
    renderModelsStore();
  }));
  box.appendChild(urow);
  const imp = d.import || {};
  if (imp.state === "downloading") {
    msBar(box, imp.percent);
    msNote(box, "Importing " + (imp.name || "model") + "\u2026 " + Math.round(imp.percent) + "% \xB7 " + fmtGB(imp.done) + (imp.total ? " of " + fmtGB(imp.total) : ""));
    const crow = document.createElement("div");
    crow.className = "mc-actions";
    crow.appendChild(msBtn("Cancel import", async () => {
      await msPost("/api/models/cancel", { id: "import" });
      renderModelsStore();
    }));
    box.appendChild(crow);
  } else if (imp.state === "paused") {
    msNote(box, "Import paused at " + Math.round(imp.percent) + "%. The partial file is kept.");
    const rrow = document.createElement("div");
    rrow.className = "mc-actions";
    rrow.appendChild(msBtn("Resume import", async () => {
      const dd = await msPost(
        "/api/models/import",
        { url: imp.origin, name: imp.name }
      );
      if (dd.error) {
        alert(dd.error);
        return;
      }
      renderModelsStore();
    }));
    rrow.appendChild(msBtn("Cancel import", async () => {
      await msPost("/api/models/cancel", { id: "import" });
      renderModelsStore();
    }));
    box.appendChild(rrow);
  } else if (imp.state === "error") {
    msNote(box, "Import error: " + (imp.error || "unknown"));
  }
  let active = imp.state === "downloading" || imp.state === "verifying";
  for (const m of d.models || [])
    if (m.download && (m.download.state === "downloading" || m.download.state === "verifying"))
      active = true;
  if (active) {
    if (!modelsStoreTimer)
      modelsStoreTimer = setInterval(() => {
        if ($("todoPanel").classList.contains("hidden") || $("todoTitle").textContent !== "Model store") {
          clearInterval(modelsStoreTimer);
          modelsStoreTimer = null;
          return;
        }
        renderModelsStore();
      }, 2e3);
  } else if (modelsStoreTimer) {
    clearInterval(modelsStoreTimer);
    modelsStoreTimer = null;
  }
}
var PHONE_AGENT_DEFAULT_STEPS = 25;
var phoneGuardForce = false;
function phoneGuardOnAndroid() {
  if (phoneGuardForce) return true;
  try {
    if (typeof window === "undefined" || !window.GhostNative) return false;
    const host = window.location && window.location.hostname || "";
    return host === "127.0.0.1" || host === "localhost";
  } catch (e) {
    return false;
  }
}
function phoneGuardForced(v) {
  phoneGuardForce = !!v;
}
function agentStepDefault() {
  return phoneGuardOnAndroid() ? PHONE_AGENT_DEFAULT_STEPS : AGENT_MAX_STEPS;
}
function agentStepCap() {
  const raw = settings.agentStepsChosen ? Number(settings.agentMaxSteps) : agentStepDefault();
  return Math.max(10, Math.min(
    120,
    raw || agentStepDefault()
  ));
}
function applyAgentStepsPhoneNote() {
  const el = $("agentStepsPhoneNote");
  if (!el) return;
  if (phoneGuardOnAndroid()) {
    el.textContent = "On this phone, agent runs default to " + PHONE_AGENT_DEFAULT_STEPS + " steps, to keep runs short on battery and heat. Pick any value above to use it instead.";
    el.classList.remove("hidden");
  } else {
    el.classList.add("hidden");
  }
}
try {
  window.__ghostPhoneGuard = {
    phoneGuardOnAndroid,
    phoneGuardForced,
    agentStepDefault,
    agentStepCap,
    applyAgentStepsPhoneNote,
    PHONE_AGENT_DEFAULT_STEPS
  };
} catch (e) {
}
function shortModelLabel(modelName) {
  const name = String(modelName || "");
  const m = name.match(/(\d+(?:\.\d+)?)\s*B\b/i);
  if (m) return m[1] + "B \xB7 on-device";
  if (!name) return "model";
  return name.length > 20 ? name.slice(0, 19) + "\u2026" : name;
}
try {
  window.__ghostChip = { shortModelLabel };
} catch (e) {
}
async function pollHealth() {
  try {
    const r = await fetch("/api/health");
    const d = await r.json();
    modelUp = d.model === "up";
    if (d.version)
      $("setVersion").textContent = "v" + d.version;
    $("modelInfo").textContent = "Model: " + d.modelName + " \xB7 status: " + d.model + (d.llama === "missing" ? " \xB7 llama.cpp is not downloaded yet - the editor works, the AI waits (Settings)" : d.llama === "downloading" ? " \xB7 downloading llama.cpp\u2026" : d.llama === "error" ? " \xB7 llama.cpp download failed (Settings)" : "");
    const pill = $("modelPill");
    pill.textContent = modelUp ? shortModelLabel(d.modelName) : "model: down";
    pill.title = d.modelName || "";
    pill.className = "pill " + (modelUp ? "up" : "down");
    $("startModelBtn").classList.toggle("hidden", modelUp);
  } catch (e) {
  }
}
$("startModelBtn").onclick = async () => {
  $("modelPill").textContent = "model: starting\u2026";
  $("modelPill").className = "pill loading";
  $("startModelBtn").classList.add("hidden");
  await fetch("/api/model/start", { method: "POST" });
};
setInterval(pollHealth, 4e3);
pollHealth();
async function fetchModelListing() {
  try {
    const r = await fetch("/api/model/switch");
    const d = await r.json();
    if (d && d.platform === "phone" && Array.isArray(d.models))
      return msNormalizeListing(d, "phone");
  } catch (e) {
  }
  const r2 = await fetch("/api/models/store");
  return msNormalizeListing(await r2.json(), "desktop");
}
async function postModelSwitch(id) {
  if (chatModelSwitcher.state.source === "phone")
    return postJson("/api/model/switch", { id });
  return postJson(
    "/api/models/active",
    { id, chatSwitch: true }
  );
}
function setModelSwitchLock(on) {
  const ta = $("chatText"), btn = $("chatSend"), sel = $("chatModelSel");
  if (!ta || !btn || !sel) return;
  ta.disabled = !!on;
  btn.disabled = !!on;
  sel.disabled = !!on;
  if (on) {
    btn.textContent = "Switching\u2026";
    $("chatModelState").textContent = "switching model\u2026";
  } else {
    btn.textContent = "Send";
    btn.onclick = sendChat;
    syncChatModelUi();
  }
}
function syncChatModelUi() {
  const sel = $("chatModelSel");
  if (!sel) return;
  const st = chatModelSwitcher.state;
  while (sel.firstChild) sel.removeChild(sel.firstChild);
  const installed = st.models.filter((m) => m.installed);
  if (!installed.length) {
    const o = document.createElement("option");
    o.value = "";
    o.textContent = "no model installed";
    sel.appendChild(o);
    sel.disabled = true;
    return;
  }
  sel.disabled = chatModelSwitcher.state.switching;
  for (const m of installed) {
    const o = document.createElement("option");
    o.value = m.id;
    o.textContent = m.label + " \xB7 " + fmtGB(m.bytes);
    sel.appendChild(o);
  }
  sel.value = st.activeId;
  sel.title = "Chat model - switch without losing this conversation";
}
var chatModelSwitcher = msCreateSwitcher({
  fetchListing: fetchModelListing,
  postSwitch: postModelSwitch,
  isAgentRunning: () => agentRunning,
  isChatBusy: () => !!chatAbort,
  getHistory: () => history2,
  pushDivider: (text) => {
    history2.push({ role: "divider", content: text });
    addMsg("SYSTEM", text);
    saveHistory();
  },
  setLock: setModelSwitchLock,
  reserveTokens: () => answerMaxTokens(
    settings.chatLength,
    settings.shortAnswers,
    BEHAVIOR.chat.maxTokens,
    settings.customTokens
  ),
  systemAllowance: () => 1200
});
async function refreshChatModels() {
  try {
    await chatModelSwitcher.refresh();
  } catch (e) {
  }
  syncChatModelUi();
}
function activeModelCtxTokens() {
  const m = chatModelSwitcher.activeModel();
  if (m && m.ctxTokens) return m.ctxTokens;
  return chatModelSwitcher.state.source === "phone" ? 4096 : MS_DESKTOP_CTX;
}
$("chatModelSel").onchange = async (e) => {
  const id = e.target.value;
  const st = $("chatModelState");
  const r = await chatModelSwitcher.switchTo(id);
  if (r.ok) {
    if (st) st.textContent = "";
    pollHealth();
  } else if (r.reason === "load-failed") {
    const now = chatModelSwitcher.activeModel();
    addMsg("SYSTEM", "Model switch failed: " + r.error + (r.restored && now ? " Still on " + now.label + " - the conversation is unchanged." : " The model is down - use Start model. The conversation is unchanged."));
    if (st) st.textContent = r.restored ? "switch failed - previous model kept" : "switch failed - model down";
    pollHealth();
  } else {
    addMsg("SYSTEM", r.text);
    if (st) st.textContent = "";
  }
  syncChatModelUi();
};
refreshChatModels();
$("chatOptsBtn").onclick = () => $("chatOpts").classList.toggle("hidden");
var SHEET_STOPS = ["min", "mid", "full"];
function cycleSheetStop(stop) {
  const i = SHEET_STOPS.indexOf(stop);
  return SHEET_STOPS[(i + 1) % SHEET_STOPS.length];
}
function nextSheetStop(stop, dir) {
  const i = SHEET_STOPS.indexOf(stop);
  const j = Math.min(
    SHEET_STOPS.length - 1,
    Math.max(0, i + (dir > 0 ? 1 : -1))
  );
  return SHEET_STOPS[j];
}
try {
  window.__ghostSheet = {
    SHEET_STOPS,
    cycleSheetStop,
    nextSheetStop
  };
} catch (e) {
}
var drawerMode = "files";
function currentSheetStop() {
  if (document.body.classList.contains("chat-min"))
    return "min";
  if (document.body.classList.contains("sheet-full"))
    return "full";
  return "mid";
}
function setSheet(stop) {
  document.body.classList.toggle(
    "chat-min",
    stop === "min"
  );
  document.body.classList.toggle(
    "sheet-full",
    stop === "full"
  );
  try {
    localStorage.setItem("ghostide-sheet", stop);
  } catch (e) {
  }
  syncChatToggle();
  syncViewBar();
}
function syncChatToggle() {
  const stop = currentSheetStop();
  $("chatToggle").textContent = stop === "min" ? "\u25B8" : "\u25BE";
  $("chatToggle").setAttribute(
    "aria-label",
    stop === "min" ? "Expand chat" : stop === "mid" ? "Expand chat fully" : "Collapse chat"
  );
}
$("chatToggle").onclick = () => setSheet(cycleSheetStop(currentSheetStop()));
var gripY = null;
$("sheetGrip").addEventListener("pointerdown", (e) => {
  gripY = e.clientY;
});
window.addEventListener("pointerup", (e) => {
  if (gripY === null) return;
  const dy = e.clientY - gripY;
  gripY = null;
  if (Math.abs(dy) < 36) return;
  setSheet(nextSheetStop(
    currentSheetStop(),
    dy < 0 ? 1 : -1
  ));
});
function setDrawer(open, mode) {
  if (mode) drawerMode = mode;
  if (open) closeOverlayPanels(null);
  document.body.classList.toggle("drawer-open", open);
  syncViewBar();
}
function syncViewBar() {
  const drawer = document.body.classList.contains("drawer-open");
  const stop = currentSheetStop();
  $("viewFiles").classList.toggle(
    "active",
    drawer && drawerMode === "files"
  );
  $("viewGit").classList.toggle(
    "active",
    drawer && drawerMode === "git"
  );
  $("viewChat").classList.toggle(
    "active",
    stop !== "min"
  );
  $("viewCode").classList.toggle(
    "active",
    !drawer && stop === "min"
  );
}
$("viewFiles").onclick = () => setDrawer(
  !(document.body.classList.contains("drawer-open") && drawerMode === "files"),
  "files"
);
$("viewGit").onclick = () => {
  const wasGit = document.body.classList.contains("drawer-open") && drawerMode === "git";
  setDrawer(!wasGit, "git");
  if (!wasGit) setTimeout(() => {
    const g = $("gitPanel");
    if (g) g.scrollIntoView({ block: "start" });
  }, 90);
};
$("viewCode").onclick = () => {
  setDrawer(false);
  setSheet("min");
};
$("viewChat").onclick = () => setSheet(
  currentSheetStop() === "min" ? "mid" : "min"
);
var OVERLAY_PANEL_IDS = [
  "settingsPanel",
  "findPanel",
  "diffPanel",
  "conflictPanel",
  "toolsPanel",
  "todoPanel",
  "snipPanel",
  "previewPanel",
  "quickPanel",
  "keysPanel",
  "pluginPanel",
  "tasksPanel",
  "supervisionPanel"
];
function closeOverlayPanels(exceptId) {
  if (window.innerWidth > 900) return;
  for (const id of OVERLAY_PANEL_IDS) {
    if (id === exceptId) continue;
    const el = document.getElementById(id);
    if (el && !el.classList.contains("hidden"))
      el.classList.add("hidden");
  }
}
try {
  const soloWasHidden = {};
  const soloObs = new MutationObserver((muts) => {
    for (const m of muts) {
      const el = m.target;
      const hidden = el.classList.contains("hidden");
      const was = soloWasHidden[el.id];
      soloWasHidden[el.id] = hidden;
      if (was === true && !hidden)
        closeOverlayPanels(el.id);
    }
  });
  for (const id of OVERLAY_PANEL_IDS) {
    const el = document.getElementById(id);
    if (el) {
      soloWasHidden[id] = el.classList.contains("hidden");
      soloObs.observe(
        el,
        { attributes: true, attributeFilter: ["class"] }
      );
    }
  }
} catch (e) {
}
try {
  let stop = localStorage.getItem("ghostide-sheet");
  if (!stop) {
    const legacy = localStorage.getItem("ghostide-chat-min");
    stop = legacy === "1" ? "min" : legacy === "0" ? "mid" : window.innerWidth <= 900 ? "min" : "mid";
  }
  setSheet(stop);
} catch (e) {
  syncChatToggle();
  syncViewBar();
}
var CHAT_STYLES = {
  balanced: { label: "Balanced", instruction: "" },
  teacher: { label: "Teacher", instruction: "Answer like a patient teacher: explain the idea first in plain words, then show the code, then give one short example. Define any term the first time you use it." },
  codeonly: { label: "Code only", instruction: "Answer with code only, plus at most one short comment line per block. No explanations before or after the code unless I ask for them." },
  reviewer: { label: "Reviewer", instruction: "Answer like a strict code reviewer: lead with problems (bugs, edge cases, risks) in priority order, each with the line it is on and a concrete fix. Skip praise and summaries." },
  rubberduck: { label: "Rubber duck", instruction: "Act as a rubber duck: do not write the fix or the answer. Ask one focused question at a time about my code and my thinking, and reflect back what I say, until I see the answer myself." }
};
var QUICK_PROMPTS = [
  {
    id: "explain",
    label: "Explain this file",
    text: "Explain how {file} works, section by section, in plain words."
  },
  {
    id: "bugs",
    label: "Find bugs",
    text: "Look for bugs and edge cases in {file}. List each one with the line it is on and a fix."
  },
  {
    id: "tests",
    label: "Write tests",
    text: "Write tests for the main behavior in {file}. Cover the happy path and the edge cases."
  },
  {
    id: "simplify",
    label: "Simplify",
    text: "Show a simpler version of the hardest part of {file}, and say what changed and why."
  },
  {
    id: "document",
    label: "Document",
    text: "Write clear comments and a short header doc for {file}, without changing its behavior."
  }
];
function personaSuffix(styleId, custom) {
  let s = "";
  const st = CHAT_STYLES[styleId];
  if (st && st.instruction)
    s += "\n\nAnswer style: " + st.instruction;
  const c = (custom || "").trim().slice(0, 1e3);
  if (c) s += "\n\nThe user's own instructions for every answer:\n" + c;
  return s;
}
function answerMaxTokens(lenId, shortLegacy, base, custom) {
  if (lenId === "short") return 512;
  if (lenId === "long") return 2048;
  if (lenId === "custom") {
    const n = parseInt(custom, 10);
    return n >= 128 && n <= 2048 ? n : base;
  }
  if (lenId === "normal") return base;
  return shortLegacy ? 512 : base;
}
function windowHistory(msgs, turns) {
  const t = parseInt(turns, 10);
  if (!t || t <= 0) return msgs.slice();
  return msgs.slice(-t * 2);
}
function quickPromptText(id, fileName) {
  const p = QUICK_PROMPTS.find((q) => q.id === id);
  if (!p) return "";
  return p.text.split("{file}").join(fileName || "this file");
}
function msgStamp(d) {
  const p2 = (n) => String(n).padStart(2, "0");
  return p2(d.getHours()) + ":" + p2(d.getMinutes());
}
try {
  window.__ghostChatOpts = {
    CHAT_STYLES,
    QUICK_PROMPTS,
    personaSuffix,
    answerMaxTokens,
    windowHistory,
    quickPromptText,
    msgStamp
  };
} catch (e) {
}
var CONTINUE_TEXT = "Continue exactly where you left off. Finish the answer; do not repeat what you already said.";
function estTokens(text) {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}
function counterText(text) {
  if (!text) return "";
  return text.length + " chars \xB7 ~" + estTokens(text) + " tok";
}
function chatDraftKey(scope) {
  return "ghostide-chatdraft:" + scope;
}
try {
  window.__ghostComposer = {
    CONTINUE_TEXT,
    estTokens,
    counterText,
    chatDraftKey
  };
} catch (e) {
}
var DEFAULT_SESSION = { id: "s1", name: "Chat 1" };
function normalizeSessions(list) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  if (Array.isArray(list)) {
    for (const s of list) {
      if (!s || typeof s.id !== "string" || !s.id) continue;
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      out.push({
        id: s.id,
        name: typeof s.name === "string" && s.name.trim() ? s.name.trim().slice(0, 40) : "Chat"
      });
    }
  }
  if (!out.length) out.push({
    id: DEFAULT_SESSION.id,
    name: DEFAULT_SESSION.name
  });
  return out;
}
function sessionHistoryKey(scope, id) {
  const base = "ghostide-history:" + scope;
  return !id || id === DEFAULT_SESSION.id ? base : base + ":" + id;
}
function nextSessionName(list) {
  const used = new Set(list.map((s) => s.name));
  let n = list.length + 1;
  while (used.has("Chat " + n)) n++;
  return "Chat " + n;
}
function removeSession(list, id) {
  if (list.length <= 1) return { list, removed: false };
  const next = list.filter((s) => s.id !== id);
  return { list: next, removed: next.length !== list.length };
}
try {
  window.__ghostSessions = {
    DEFAULT_SESSION,
    normalizeSessions,
    sessionHistoryKey,
    nextSessionName,
    removeSession
  };
} catch (e) {
}
function normalizePrompts(list) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  if (Array.isArray(list)) {
    for (const p of list) {
      if (!p || typeof p.name !== "string" || typeof p.text !== "string") continue;
      const name = p.name.trim().slice(0, 40);
      const text = p.text.trim().slice(0, 4e3);
      if (!name || !text || seen.has(name)) continue;
      seen.add(name);
      out.push({ name, text });
    }
  }
  return out;
}
function upsertPrompt(list, name, text) {
  const clean = normalizePrompts([{ name, text }]);
  if (!clean.length) return normalizePrompts(list);
  const rest = normalizePrompts(list).filter((p) => p.name !== clean[0].name);
  rest.push(clean[0]);
  return rest;
}
function removePrompt(list, name) {
  return normalizePrompts(list).filter((p) => p.name !== name);
}
function promptByName(list, name) {
  return normalizePrompts(list).find((p) => p.name === name) || null;
}
try {
  window.__ghostPrompts = {
    normalizePrompts,
    upsertPrompt,
    removePrompt,
    promptByName
  };
} catch (e) {
}
var TEMP_PRESETS = {
  precise: 0.1,
  balanced: 0.3,
  creative: 0.7
};
function genStats(chars, ms) {
  if (!chars || !ms || ms <= 0) return "";
  const tok = Math.ceil(chars / 4);
  const secs = (ms / 1e3).toFixed(1);
  const rate = Math.max(1, Math.round(tok / (ms / 1e3)));
  return "answered in " + secs + "s \xB7 ~" + tok + " tok \xB7 ~" + rate + " tok/s (estimates)";
}
try {
  window.__ghostSampling = { TEMP_PRESETS, genStats };
} catch (e) {
}
var LINE_HEIGHTS = ["1.3", "1.45", "1.6", "1.8"];
function readingState(s) {
  return {
    lineHeight: LINE_HEIGHTS.includes(s.lineHeight) ? s.lineHeight : "1.45",
    classes: [
      s.ligatures === false ? "lig-off" : "",
      s.lineNumbers === false ? "linenums-off" : "",
      s.activeLine === false ? "activeline-off" : ""
    ].filter(Boolean)
  };
}
try {
  window.__ghostReading = {
    LINE_HEIGHTS,
    readingState
  };
} catch (e) {
}
function escHtmlBasic(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function chatToMarkdown(hist) {
  return "# GhostIDE chat export\n\n" + hist.map((m) => (m.role === "user" ? "**You:** " : "**Ghost:** ") + m.content).join("\n\n---\n\n") + "\n";
}
function chatToText(hist) {
  return "GhostIDE chat export\n\n" + hist.map((m) => (m.role === "user" ? "You: " : "Ghost: ") + m.content).join("\n\n---\n\n") + "\n";
}
function chatToHtml(hist) {
  const parts = hist.map((m) => "<h3>" + (m.role === "user" ? "You" : "Ghost") + "</h3>\n<pre>" + escHtmlBasic(m.content) + "</pre>");
  return '<!doctype html>\n<html><head><meta charset="utf-8"><title>GhostIDE chat export</title><style>body{font-family:system-ui;background:#131519;color:#e6e6e6;max-width:760px;margin:24px auto;padding:0 16px}h3{color:#9a9fb0;margin:18px 0 4px}pre{white-space:pre-wrap;margin:0}</style></head><body><h1>GhostIDE chat export</h1>\n' + parts.join("\n") + "\n</body></html>\n";
}
function chatStats(hist) {
  let words = 0;
  for (const m of hist)
    words += (m.content.match(/\S+/g) || []).length;
  return {
    messages: hist.length,
    words,
    estTokens: Math.ceil(hist.reduce((a, m) => a + m.content.length, 0) / 4)
  };
}
function chatStatsText(hist) {
  const s = chatStats(hist);
  if (!s.messages) return "No messages yet.";
  return s.messages + " messages \xB7 ~" + s.words.toLocaleString() + " words \xB7 ~" + s.estTokens.toLocaleString() + " tok (estimates)";
}
try {
  window.__ghostExport = {
    chatToMarkdown,
    chatToText,
    chatToHtml,
    chatStats,
    chatStatsText
  };
} catch (e) {
}
var SLASH_COMMANDS = [
  {
    cmd: "explain",
    kind: "ai",
    blurb: "Explain the current file or selection"
  },
  {
    cmd: "fix",
    kind: "ai",
    blurb: "Find and fix bugs in the current file or selection"
  },
  {
    cmd: "tests",
    kind: "ai",
    blurb: "Write tests for the current file or selection"
  },
  {
    cmd: "doc",
    kind: "ai",
    blurb: "Document the current file or selection"
  },
  {
    cmd: "rename",
    kind: "local",
    blurb: "Rename this chat: /rename My chat"
  },
  {
    cmd: "star",
    kind: "local",
    blurb: "Star or unstar this chat"
  },
  {
    cmd: "scratch",
    kind: "local",
    blurb: "Open the scratchpad"
  },
  {
    cmd: "backup",
    kind: "local",
    blurb: "Export all GhostIDE data"
  },
  {
    cmd: "sees",
    kind: "local",
    blurb: "Preview what Ghost sees"
  },
  { cmd: "clear", kind: "local", blurb: "Clear this chat" },
  {
    cmd: "export",
    kind: "local",
    blurb: "Export this chat (selected format)"
  },
  {
    cmd: "regen",
    kind: "local",
    blurb: "Regenerate the last answer"
  },
  { cmd: "help", kind: "local", blurb: "Show this list" }
];
function parseSlash(text) {
  if (!text || text[0] !== "/") return null;
  const m = text.slice(1).match(/^(\w+)(?:\s+([\s\S]*))?$/);
  if (!m) return null;
  const hit = SLASH_COMMANDS.find(
    (c) => c.cmd === m[1].toLowerCase()
  );
  if (!hit) return null;
  return {
    cmd: hit.cmd,
    kind: hit.kind,
    arg: (m[2] || "").trim()
  };
}
function slashHelpText() {
  return "Slash commands:\n" + SLASH_COMMANDS.map(
    (c) => "/" + c.cmd + " - " + c.blurb
  ).join("\n");
}
try {
  window.__ghostSlash = {
    SLASH_COMMANDS,
    parseSlash,
    slashHelpText
  };
} catch (e) {
}
var CHAT_FS = ["12", "13", "15"];
var CHAT_WIDTHS = ["320", "360", "460", "560"];
function displayState(s) {
  return {
    chatFs: CHAT_FS.includes(String(s.chatFs)) ? String(s.chatFs) : "13",
    chatW: CHAT_WIDTHS.includes(String(s.chatWidth)) ? String(s.chatWidth) : "360",
    classes: [
      s.bubbles === true ? "chat-bubbles" : "",
      s.roleLabels === false ? "no-roles" : ""
    ].filter(Boolean)
  };
}
try {
  window.__ghostDisplay = {
    CHAT_FS,
    CHAT_WIDTHS,
    displayState
  };
} catch (e) {
}
var SLICE_BUDGETS = [3e3, 6e3, 12e3, 2e4];
function clampSliceBudget(v) {
  const n = parseInt(v, 10);
  return SLICE_BUDGETS.includes(n) ? n : 6e3;
}
function sliceBudget() {
  return clampSliceBudget(settings.sliceBudget);
}
var DIFF_CAP = 6e3;
function diffSnippet(diff) {
  if (!diff || !diff.trim()) return "";
  if (diff.length <= DIFF_CAP) return diff;
  return diff.slice(0, DIFF_CAP) + "\n... (diff truncated)";
}
try {
  window.__ghostContextCtl = {
    SLICE_BUDGETS,
    clampSliceBudget,
    diffSnippet
  };
} catch (e) {
}
function rowMatches(text, q) {
  if (!q) return true;
  return String(text).toLowerCase().includes(String(q).toLowerCase());
}
function sanitizeImportedSettings(obj, schema) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const out = {};
  for (const k of Object.keys(schema)) {
    if (k in obj && typeof obj[k] === typeof schema[k]) {
      if (typeof obj[k] === "string" && obj[k].length > 2e4) continue;
      out[k] = obj[k];
    }
  }
  return Object.keys(out).length ? out : null;
}
try {
  window.__ghostSetUtil = {
    rowMatches,
    sanitizeImportedSettings
  };
} catch (e) {
}
function extractCodeBlocks(text) {
  const out = [];
  const re = /```[^\n]*\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(text)) !== null)
    out.push(m[1].replace(/\n$/, ""));
  return out;
}
function trimForEdit(hist, idx) {
  if (idx < 0 || idx >= hist.length) return null;
  if (hist[idx].role !== "user") return null;
  return { kept: hist.slice(0, idx), text: hist[idx].content };
}
function answerFilename(d) {
  const p = (n) => String(n).padStart(2, "0");
  return "answer-" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + ".md";
}
try {
  window.__ghostMsgTools = {
    extractCodeBlocks,
    trimForEdit,
    answerFilename
  };
} catch (e) {
}
function msgMatches(text, q) {
  if (!q) return true;
  return String(text).toLowerCase().includes(String(q).toLowerCase());
}
try {
  window.__ghostFindChat = { msgMatches };
} catch (e) {
}
var SHORTCUTS = [
  { keys: "Ctrl + .", what: "Jump to the chat box" },
  { keys: "Ctrl + /", what: "Show or hide Chat options" },
  { keys: "Ctrl + L", what: "Clear this chat (asks first)" },
  { keys: "Ctrl + Shift + Down", what: "Next chat" },
  { keys: "Ctrl + Shift + Up", what: "Previous chat" },
  { keys: "Ctrl + K", what: "Quick open (existing)" },
  { keys: "Ctrl + Shift + P", what: "Command palette (existing)" },
  { keys: "Ctrl + Shift + O", what: "Symbol search (existing)" }
];
function stepSession(list, activeId, dir) {
  if (!list.length) return activeId;
  const i = list.findIndex((s) => s.id === activeId);
  if (i < 0) return list[0].id;
  return list[(i + dir + list.length) % list.length].id;
}
function shortcutHelpText() {
  return "Keyboard shortcuts (outside the code editor):\n" + SHORTCUTS.map((s) => s.keys + " - " + s.what).join("\n");
}
try {
  window.__ghostShortcuts = {
    SHORTCUTS,
    stepSession,
    shortcutHelpText
  };
} catch (e) {
}
function speakText(text) {
  return String(text).replace(/```[\s\S]*?```/g, " (code block) ").replace(/`([^`]+)`/g, "$1").replace(/^#{1,6}\s+/gm, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\s+/g, " ").trim().slice(0, 4e3);
}
try {
  window.__ghostSpeak = { speakText };
} catch (e) {
}
var LANG_NAMES = {
  js: "JavaScript",
  mjs: "JavaScript",
  ts: "TypeScript",
  tsx: "TypeScript",
  jsx: "JavaScript",
  py: "Python",
  html: "HTML",
  css: "CSS",
  json: "JSON",
  md: "Markdown",
  java: "Java",
  kt: "Kotlin",
  sh: "Shell",
  yaml: "YAML",
  yml: "YAML",
  toml: "TOML",
  xml: "XML",
  sql: "SQL",
  c: "C",
  h: "C",
  cpp: "C++",
  rs: "Rust",
  go: "Go",
  php: "PHP",
  rb: "Ruby",
  txt: "Text"
};
function langName(path) {
  if (!path) return "";
  const ext = path.split(".").pop().toLowerCase();
  if (!ext || ext === path.toLowerCase()) return "Text";
  return LANG_NAMES[ext] || ext.toUpperCase();
}
function cursorStatus(line, col, lines, chars, selLen, selLines, selWords) {
  let s = "Ln " + line + ", Col " + col + " \xB7 " + lines + " lines \xB7 " + chars + " chars";
  if (selLen > 0) {
    s += " \xB7 " + selLen + " selected";
    if (selWords) s += " (" + selWords + " words)";
    if (selLines > 1) s += " (" + selLines + " lines)";
  }
  return s;
}
try {
  window.__ghostStatus = {
    LANG_NAMES,
    langName,
    cursorStatus
  };
} catch (e) {
}
function buildHelpText() {
  return "GhostIDE help\nAnswer styles: " + Object.keys(CHAT_STYLES).join(", ") + "\nQuick prompts: " + QUICK_PROMPTS.map((q) => q.label).join(", ") + "\nSlash commands: " + SLASH_COMMANDS.map((c) => "/" + c.name).join(" ") + "\n" + shortcutHelpText() + "\nTips: quick prompts fill the box without sending. Continue asks for the next part of a cut-off answer. Edit & resend on one of your messages rewinds the chat to it. Find in chat lives in Chat options.";
}
try {
  window.__ghostHelp = { buildHelpText };
} catch (e) {
}
var ACCENTS = {
  green: { base: "#2c6e49", hi: "#35855a" },
  violet: { base: "#6716f3", hi: "#7d3bff" },
  /* v3.40.0 a11y: the blue / amber / rose / teal hi
     values failed WCAG AA for the white text that
     sits on a primary button's hover state (3.68 /
     3.19 / 4.07 / 2.49 against 4.5:1) and the hi also
     draws the focus outline. Rebalanced one step
     darker, same hues: blue #3370e8 (4.54), amber
     #b45e07 (4.62), rose #cf3752 (4.86), teal
     #0b7c6f (5.09); each still measures 3.4:1 or
     better against the app background for the focus
     indicator. Green and violet already passed. */
  blue: { base: "#2563eb", hi: "#3370e8" },
  amber: { base: "#b45309", hi: "#b45e07" },
  rose: { base: "#be2f4a", hi: "#cf3752" },
  teal: { base: "#0f766e", hi: "#0b7c6f" }
};
function accentPair(name) {
  return ACCENTS[name] || ACCENTS.green;
}
try {
  window.__ghostAccent = { ACCENTS, accentPair };
} catch (e) {
}
var NOTIFY_SOUNDS = {
  off: [],
  soft: [{ f: 880, d: 0.12, at: 0 }],
  chime: [
    { f: 660, d: 0.14, at: 0 },
    { f: 990, d: 0.2, at: 0.13 }
  ],
  pop: [
    { f: 520, d: 0.07, at: 0 },
    { f: 780, d: 0.09, at: 0.06 }
  ]
};
function beepSpec(name) {
  return NOTIFY_SOUNDS[name] || NOTIFY_SOUNDS.soft;
}
try {
  window.__ghostSound = { NOTIFY_SOUNDS, beepSpec };
} catch (e) {
}
function backupKeyOk(key) {
  return typeof key === "string" && key.startsWith("ghostide-") && key.length > 9 && key.length <= 512 && !/[\x00-\x1f\x7f]/.test(key);
}
function buildBackup(map) {
  const data = {};
  for (const k of Object.keys(map)) {
    if (backupKeyOk(k) && typeof map[k] === "string")
      data[k] = map[k];
  }
  return { app: "ghostide-backup", version: 1, data };
}
function parseBackup(text) {
  let o;
  try {
    o = JSON.parse(text);
  } catch (e) {
    return null;
  }
  if (!o || o.app !== "ghostide-backup" || o.version !== 1 || !o.data || typeof o.data !== "object") return null;
  const keys = Object.keys(o.data);
  if (!keys.length || keys.length > 500) return null;
  const out = {};
  for (const k of keys) {
    if (!backupKeyOk(k)) return null;
    if (typeof o.data[k] !== "string" || o.data[k].length > 2e6) return null;
    out[k] = o.data[k];
  }
  return out;
}
try {
  window.__ghostBackup = {
    backupKeyOk,
    buildBackup,
    parseBackup
  };
} catch (e) {
}
function isNearBottom(st, ch, sh, thr) {
  return sh - (st + ch) <= (thr || 80);
}
function shouldChatScroll(auto, wasNear) {
  return auto !== false || !!wasNear;
}
try {
  window.__ghostScroll = {
    isNearBottom,
    shouldChatScroll
  };
} catch (e) {
}
var SENT_CAP = 50;
function pushSent(list, text) {
  const t = String(text || "").trim();
  const out = list.filter((x) => x !== t);
  if (t) out.push(t);
  return out.slice(-SENT_CAP);
}
function navSent(list, idx, dir) {
  if (!list.length) return { idx: -1, text: null };
  if (dir < 0) {
    const n = idx === -1 ? list.length - 1 : Math.max(0, idx - 1);
    return { idx: n, text: list[n] };
  }
  if (idx === -1 || idx + 1 >= list.length)
    return { idx: -1, text: null };
  return { idx: idx + 1, text: list[idx + 1] };
}
try {
  window.__ghostInputHist = {
    SENT_CAP,
    pushSent,
    navSent
  };
} catch (e) {
}
function insertionText(text) {
  const blocks = extractCodeBlocks(text);
  return blocks.length ? blocks.join("\n\n") : String(text);
}
try {
  window.__ghostInsert = { insertionText };
} catch (e) {
}
function dupSessionName(name) {
  return (name || "Chat") + " copy";
}
function sessionOptionLabel(s, count) {
  return s.name + " (" + count + ")";
}
function planDuplicate(list, activeId, newId) {
  const src = list.find((s) => s.id === activeId);
  if (!src) return null;
  const copy = { id: newId, name: dupSessionName(src.name) };
  return { list: [...list, copy], copy };
}
try {
  window.__ghostSessions2 = {
    dupSessionName,
    sessionOptionLabel,
    planDuplicate
  };
} catch (e) {
}
function applyProfile(current, profile) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return { ...current };
  const clean = sanitizeImportedSettings(profile, current);
  return { ...current, ...clean || {} };
}
function profileNames(map) {
  if (!map || typeof map !== "object") return [];
  return Object.keys(map).sort((a, b) => a.localeCompare(b));
}
try {
  window.__ghostProfiles = {
    applyProfile,
    profileNames
  };
} catch (e) {
}
var PIN_CAP = 3;
function togglePin(list, path) {
  if (!path) return list.slice();
  if (list.includes(path))
    return list.filter((p) => p !== path);
  return [...list, path].slice(-PIN_CAP);
}
function pinKey(scope) {
  return "ghostide-pinned:" + scope;
}
try {
  window.__ghostPinFiles = {
    PIN_CAP,
    togglePin,
    pinKey
  };
} catch (e) {
}
function trimScratch(text) {
  const t = String(text || "").trim();
  return t ? t : null;
}
try {
  window.__ghostScratch = { trimScratch };
} catch (e) {
}
var CHAT_FONTS = {
  default: "",
  system: "ui-sans-serif, system-ui, sans-serif",
  mono: "ui-monospace, Menlo, Consolas, monospace",
  serif: "Georgia, 'Times New Roman', serif"
};
function chatFontStack(name) {
  return CHAT_FONTS[name] || "";
}
try {
  window.__ghostAppear2 = {
    CHAT_FONTS,
    chatFontStack
  };
} catch (e) {
}
function lastRunText(stats, temp, maxTok) {
  if (!stats) return "";
  return "Last run: " + stats + " \xB7 temp " + temp + " \xB7 max " + maxTok + " tok";
}
try {
  window.__ghostLastRun = { lastRunText };
} catch (e) {
}
function titledMarkdown(md, name) {
  return md.replace(
    "# GhostIDE chat export",
    "# " + name
  );
}
function allChatsExport(parts) {
  return parts.filter((p) => p && p.trim()).join("\n---\n\n");
}
try {
  window.__ghostExport2 = {
    titledMarkdown,
    allChatsExport
  };
} catch (e) {
}
function cmpVer(a, b) {
  const pa = String(a).split(".").map(Number);
  const pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}
function whatsNew(entries, seen) {
  if (!entries || !entries.length) return null;
  if (!seen) return null;
  const top = entries[0];
  return cmpVer(top.version, seen) > 0 ? top : null;
}
function whatsNewText(e) {
  return "What's new in v" + e.version + " (" + e.goal + "): " + e.summary;
}
try {
  window.__ghostWhatsNew = {
    cmpVer,
    whatsNew,
    whatsNewText
  };
} catch (e) {
}
function pathBase(path) {
  if (!path) return "";
  const parts = String(path).split("/").filter(Boolean);
  return parts.length ? parts[parts.length - 1] : path;
}
try {
  window.__ghostFileAct = { pathBase };
} catch (e) {
}
function planLineOp(lines, idx, op) {
  if (idx < 0 || idx >= lines.length) return null;
  const out = lines.slice();
  if (op === "dup") {
    out.splice(idx + 1, 0, lines[idx]);
    return { lines: out, idx: idx + 1 };
  }
  if (op === "del") {
    out.splice(idx, 1);
    if (!out.length) out.push("");
    return {
      lines: out,
      idx: Math.min(idx, out.length - 1)
    };
  }
  if (op === "up") {
    if (idx === 0) return { lines: out, idx };
    const t = out[idx - 1];
    out[idx - 1] = out[idx];
    out[idx] = t;
    return { lines: out, idx: idx - 1 };
  }
  if (op === "down") {
    if (idx === lines.length - 1)
      return { lines: out, idx };
    const t = out[idx + 1];
    out[idx + 1] = out[idx];
    out[idx] = t;
    return { lines: out, idx: idx + 1 };
  }
  return null;
}
try {
  window.__ghostLineOps = { planLineOp };
} catch (e) {
}
function autoChatName(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return clean.length > 28 ? clean.slice(0, 27).trim() + "\u2026" : clean;
}
function isDefaultChatName(name) {
  return /^Chat( \d+)?$/.test(String(name || ""));
}
try {
  window.__ghostAutoName = {
    autoChatName,
    isDefaultChatName
  };
} catch (e) {
}
function parseStars(raw) {
  try {
    const a = JSON.parse(raw || "[]");
    return Array.isArray(a) ? a.filter((x) => typeof x === "string") : [];
  } catch (e) {
    return [];
  }
}
function toggleStar(list, id) {
  return list.includes(id) ? list.filter((x) => x !== id) : list.concat([id]);
}
try {
  window.__ghostStars = {
    parseStars,
    toggleStar
  };
} catch (e) {
}
function systemPreview(o) {
  return [
    "Style: " + o.style,
    "Persona: " + (o.persona || "(none)"),
    "Custom instructions: " + (o.custom || "(none)"),
    "Sampling: temp " + o.temp + " \xB7 max " + o.maxTok + " tok",
    "Context: slice budget " + o.budget + " chars \xB7 history window " + o.window
  ].join("\n");
}
try {
  window.__ghostSysPrev = { systemPreview };
} catch (e) {
}
function starKeyOf(text) {
  return String(text || "").slice(0, 120);
}
function parseStarAnswers(raw) {
  try {
    const a = JSON.parse(raw || "[]");
    return Array.isArray(a) ? a.filter((x) => x && typeof x.text === "string") : [];
  } catch (e) {
    return [];
  }
}
function toggleStarAnswer(list, item) {
  const k = starKeyOf(item.text);
  const has = list.some(
    (x) => starKeyOf(x.text) === k
  );
  const out = has ? list.filter((x) => starKeyOf(x.text) !== k) : list.concat([item]);
  return out.slice(-50);
}
function isStarAnswer(list, text) {
  const k = starKeyOf(text);
  return list.some((x) => starKeyOf(x.text) === k);
}
try {
  window.__ghostStarAns = {
    starKeyOf,
    parseStarAnswers,
    toggleStarAnswer,
    isStarAnswer
  };
} catch (e) {
}
function retryText(hist) {
  if (!hist || !hist.length) return "";
  const last = hist[hist.length - 1];
  return last && last.role === "user" ? String(last.content || "") : "";
}
try {
  window.__ghostRetry = { retryText };
} catch (e) {
}
function othersOf(order, keep) {
  return order.filter((p) => p !== keep);
}
try {
  window.__ghostTabsPack = { othersOf };
} catch (e) {
}
function appInfoText(o) {
  return "GhostIDE v" + o.version + " \xB7 " + o.chats + " chats \xB7 " + o.prompts + " prompts \xB7 " + o.profiles + " profiles \xB7 " + o.starred + " starred answers \xB7 eco bundle " + o.eco;
}
try {
  window.__ghostAppInfo = { appInfoText };
} catch (e) {
}
function wrapChatClass(on) {
  return on ? "chat-wrap" : "";
}
try {
  window.__ghostWrapChat = { wrapChatClass };
} catch (e) {
}
var FS_STEPS = ["12", "13", "15"];
function stepFs(cur, dir) {
  let i = FS_STEPS.indexOf(String(cur));
  if (i < 0) i = 1;
  i = Math.min(FS_STEPS.length - 1, Math.max(0, i + dir));
  return FS_STEPS[i];
}
try {
  window.__ghostFsQuick = { FS_STEPS, stepFs };
} catch (e) {
}
function searchChats(chats, q, cap) {
  const needle = String(q || "").trim().toLowerCase();
  if (!needle) return [];
  const limit = cap || 12;
  const out = [];
  for (const c of chats || []) {
    for (const m of c.messages || []) {
      const text = String(m.content || "");
      const i = text.toLowerCase().indexOf(needle);
      if (i < 0) continue;
      const from = Math.max(0, i - 40);
      out.push({
        chat: c.name,
        role: m.role,
        excerpt: (from ? "\u2026" : "") + text.slice(from, i + needle.length + 60).replace(/\s+/g, " ") + "\u2026"
      });
      if (out.length >= limit) return out;
    }
  }
  return out;
}
function searchResultsText(q, hits) {
  if (!hits.length)
    return 'No matches for "' + q + '" in this project.';
  return hits.length + " match" + (hits.length === 1 ? "" : "es") + ' for "' + q + '":\n\n' + hits.map((h) => "[" + h.chat + "] " + (h.role === "user" ? "You" : "Ghost") + ": " + h.excerpt).join("\n\n");
}
try {
  window.__ghostChatSearch = {
    searchChats,
    searchResultsText
  };
} catch (e) {
}
function summaryRequest(hist) {
  if (!hist || hist.length < 2) return "";
  return "Summarize our conversation so far in at most 5 short bullet points: what we set out to do, what we decided, and what is still open. Plain language, no code unless it matters.";
}
try {
  window.__ghostSummarize = { summaryRequest };
} catch (e) {
}
function copyName(path) {
  const slash = path.lastIndexOf("/");
  const dir = slash >= 0 ? path.slice(0, slash + 1) : "";
  const base = slash >= 0 ? path.slice(slash + 1) : path;
  const dot2 = base.lastIndexOf(".");
  if (dot2 > 0)
    return dir + base.slice(0, dot2) + " copy" + base.slice(dot2);
  return dir + base + " copy";
}
try {
  window.__ghostDupFile = { copyName };
} catch (e) {
}
function showJump(st, ch, sh) {
  return !isNearBottom(st, ch, sh, 120);
}
try {
  window.__ghostJump = { showJump };
} catch (e) {
}
function projectHistoryKeys(scope, sessions) {
  return (sessions || []).map(
    (s) => sessionHistoryKey(scope, s.id)
  );
}
try {
  window.__ghostClearChats = { projectHistoryKeys };
} catch (e) {
}
function lastAnswerOf(hist) {
  const h = hist || [];
  for (let i = h.length - 1; i >= 0; i--) {
    if (h[i].role === "assistant")
      return String(h[i].content || "");
  }
  return "";
}
try {
  window.__ghostSpeakLast = { lastAnswerOf };
} catch (e) {
}
function repoNameFromUrl(url) {
  const clean = String(url || "").trim().replace(/\/+$/, "").replace(/\.git$/, "");
  const parts = clean.split(/[/:]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "";
}
function validRemoteUrl(url) {
  const u = String(url || "").trim();
  return !!u && !u.startsWith("-");
}
function gitAccountsBridge(g) {
  return !!g && typeof g.saveGitToken === "function" && typeof g.hasGitToken === "function" && typeof g.removeGitToken === "function";
}
function cloneRequestBody(url, dir, full) {
  return { url, dir, full: !!full };
}
function conflictSegIndices(segs) {
  const out = [];
  segs.forEach((s, i) => {
    if (s.kind === "conflict") out.push(i);
  });
  return out;
}
function nextConflictSeg(segs, fromIdx) {
  const idxs = conflictSegIndices(segs);
  if (!idxs.length) return -1;
  for (const i of idxs) if (i >= fromIdx) return i;
  return idxs[0];
}
function cardProgress(totalAtOpen, segs) {
  const remaining = conflictSegIndices(segs).length;
  return {
    total: totalAtOpen,
    remaining,
    resolved: Math.max(0, totalAtOpen - remaining)
  };
}
function aboutText(info, entry, evidence) {
  let out = info;
  if (entry) out += "\n\nLatest change (v" + entry.version + ", " + entry.goal + "): " + entry.summary;
  if (evidence) out += "\n\nBuild evidence: " + evidence;
  return out;
}
try {
  window.__ghostAbout = { aboutText };
} catch (e) {
}
var history2 = [];
var primerContext = null;
var recallContext = null;
var recallTaskLabel = "";
var GREETING = "Hey - I'm Ghost, your offline coding partner. Open a file and ask about it, or pause while typing for inline suggestions. Nothing leaves this device.";
var historyScope = null;
function historyKey() {
  return sessionHistoryKey(historyScope, activeSession);
}
function saveHistory() {
  if (!historyScope) return;
  try {
    localStorage.setItem(
      historyKey(),
      JSON.stringify(history2.slice(-60))
    );
  } catch (e) {
  }
  updateChatStats();
}
function loadHistory() {
  history2.length = 0;
  $("chatLog").innerHTML = "";
  let items = [];
  try {
    items = JSON.parse(localStorage.getItem(historyKey()) || "[]");
  } catch (e) {
    items = [];
  }
  for (const m of items) {
    if (m.role === "divider") {
      history2.push(m);
      addMsg("SYSTEM", m.content);
      continue;
    }
    if (m.role !== "user" && m.role !== "assistant") continue;
    history2.push(m);
    if (m.role === "user") {
      const body = addMsg("YOU", m.content);
      attachEditBtn(body.parentElement, history2.length - 1);
    } else {
      renderRich(addMsg("GHOST", ""), m.content);
    }
  }
  if (!items.length) addMsg("GHOST", GREETING);
  restoreChatDraft();
  updateChatStats();
  applyChatFind();
  loadPinned();
}
function renderRich(el, text) {
  el.innerHTML = "";
  const parts = text.split("```");
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      const lines = part.split("\n");
      const code = lines.slice(1).join("\n").replace(/\n$/, "");
      const wrap = document.createElement("div");
      const pre = document.createElement("pre");
      pre.textContent = code;
      const btn = document.createElement("button");
      btn.textContent = "Insert at cursor";
      btn.onclick = () => {
        const pos = view.state.selection.main.head;
        view.dispatch({
          changes: { from: pos, insert: code },
          selection: { anchor: pos + code.length }
        });
        view.focus();
      };
      wrap.appendChild(pre);
      wrap.appendChild(btn);
      el.appendChild(wrap);
    } else if (part.trim()) {
      const div = document.createElement("div");
      div.style.whiteSpace = "pre-wrap";
      div.textContent = part;
      el.appendChild(div);
    }
  });
  if (text && text.trim()) {
    const cp = document.createElement("button");
    cp.className = "msgCopy";
    cp.textContent = "\u29C9 Copy";
    cp.onclick = async () => {
      try {
        await navigator.clipboard.writeText(text);
        cp.textContent = "\u2713 Copied";
        setTimeout(() => {
          cp.textContent = "\u29C9 Copy";
        }, 1200);
      } catch (e) {
      }
    };
    el.appendChild(cp);
    const sv = document.createElement("button");
    sv.className = "msgCopy";
    sv.textContent = "\u{1F4BE} Save";
    sv.onclick = async () => {
      const d = await postJson(
        "/api/file",
        { path: answerFilename(/* @__PURE__ */ new Date()), content: text }
      );
      if (d.error) {
        alert(d.error);
        return;
      }
      await loadFiles();
      sv.textContent = "\u2713 Saved";
      setTimeout(() => {
        sv.textContent = "\u{1F4BE} Save";
      }, 1200);
    };
    el.appendChild(sv);
    const sp = document.createElement("button");
    sp.className = "msgCopy";
    sp.textContent = "\u{1F50A} Speak";
    sp.onclick = () => {
      if (!("speechSynthesis" in window)) {
        alert("Speech is not available on this device.");
        return;
      }
      if (speechSynthesis.speaking) {
        speechSynthesis.cancel();
        return;
      }
      speechSynthesis.speak(
        new SpeechSynthesisUtterance(speakText(text))
      );
    };
    el.appendChild(sp);
    const ins = document.createElement("button");
    ins.className = "msgCopy";
    ins.textContent = "\u2935 Insert";
    ins.title = "Insert into the editor at the cursor";
    ins.onclick = () => {
      if (!currentFile) {
        alert("Open a file first, then insert.");
        return;
      }
      const sel = view.state.selection.main;
      const payload = insertionText(text);
      view.dispatch({
        changes: {
          from: sel.from,
          to: sel.to,
          insert: payload
        },
        selection: { anchor: sel.from + payload.length }
      });
      view.focus();
      ins.textContent = "\u2713 Inserted";
      setTimeout(() => {
        ins.textContent = "\u2935 Insert";
      }, 1200);
    };
    el.appendChild(ins);
    const star = document.createElement("button");
    star.className = "msgCopy";
    star.textContent = isStarAnswer(
      loadStarAnswers(),
      text
    ) ? "\u2605 Starred" : "\u2606 Star";
    star.title = "Keep this answer in Starred answers";
    star.onclick = () => {
      const list = toggleStarAnswer(
        loadStarAnswers(),
        { ts: Date.now(), text }
      );
      persistStarAnswers(list);
      star.textContent = isStarAnswer(list, text) ? "\u2605 Starred" : "\u2606 Star";
    };
    el.appendChild(star);
    const blocks = extractCodeBlocks(text);
    if (blocks.length) {
      const cb2 = document.createElement("button");
      cb2.className = "msgCopy";
      cb2.textContent = "</> Code (" + blocks.length + ")";
      cb2.onclick = async () => {
        try {
          await navigator.clipboard.writeText(
            blocks.join("\n\n")
          );
          cb2.textContent = "\u2713 Copied";
          setTimeout(() => {
            cb2.textContent = "</> Code (" + blocks.length + ")";
          }, 1200);
        } catch (e) {
        }
      };
      el.appendChild(cb2);
    }
  }
}
function addMsg(who, text, stamp) {
  const wrap = document.createElement("div");
  wrap.className = "msg";
  const w = document.createElement("div");
  w.className = "who";
  w.textContent = who;
  if (settings.timestamps && stamp) {
    const st = document.createElement("span");
    st.className = "stamp";
    st.textContent = " \xB7 " + msgStamp(/* @__PURE__ */ new Date());
    w.appendChild(st);
  }
  const body = document.createElement("div");
  body.textContent = text;
  wrap.appendChild(w);
  wrap.appendChild(body);
  const logEl = $("chatLog");
  const wasNear = isNearBottom(
    logEl.scrollTop,
    logEl.clientHeight,
    logEl.scrollHeight
  );
  logEl.appendChild(wrap);
  if (shouldChatScroll(settings.autoScroll, wasNear))
    logEl.scrollTop = logEl.scrollHeight;
  return body;
}
async function sendChat() {
  const ta = $("chatText");
  const text = ta.value.trim();
  if (!text) return;
  recordSent(text);
  const slash = parseSlash(text);
  if (slash) {
    ta.value = "";
    clearChatDraft();
    updateChatCount();
    runSlash(slash);
    return;
  }
  if (!modelUp) {
    addMsg("SYSTEM", "Model is down - hit Start model first.");
    return;
  }
  if ($("planToggle") && $("planToggle").checked) {
    ta.value = "";
    runPlan(text);
    return;
  }
  if ($("agentToggle") && $("agentToggle").checked) {
    ta.value = "";
    if (agentRunning) {
      agentQueue.push(text);
      addMsg("SYSTEM", "\u{1F4E5} Agent busy - task queued (#" + agentQueue.length + "): " + text.slice(0, 80));
      return;
    }
    runAgent(text);
    return;
  }
  const SYS = BEHAVIOR.systemPrompt;
  let sysContent = SYS;
  sysContent += personaSuffix(
    settings.chatStyle,
    settings.customInstr
  );
  if ($("ctxToggle").checked) {
    const mode = $("ctxMode").value;
    if (mode === "file" && currentFile) {
      const body2 = view.state.doc.toString().slice(0, BEHAVIOR.context.fileChars);
      sysContent = SYS + "\nCurrent file: " + currentFile + "\n```\n" + body2 + "\n```";
      $("ctxMeter").textContent = "context: current file \xB7 ~" + Math.round(body2.length / 4) + " tok (rough estimate)";
    } else if (mode !== "file") {
      const d = await postJson("/api/context", {
        mode,
        budget: sliceBudget(),
        seed: currentFile || void 0
      });
      if (d.error) {
        addMsg("SYSTEM", "Project slice unavailable: " + d.error + " - sending with no project context.");
        $("ctxMeter").textContent = "context: none (slice failed)";
      } else if (d.over) {
        addMsg("SYSTEM", "Project slice is ~" + d.tokens + " tokens - over the " + sliceBudget().toLocaleString() + " budget, so this message was NOT sent. Switch context to current file, or shrink the project.");
        return;
      } else {
        sysContent = SYS + "\nProject context (" + d.mode + " slice, " + d.files + " files):\n" + d.text;
        $("ctxMeter").textContent = "context: " + d.mode + " slice \xB7 " + d.tokens.toLocaleString() + " / " + sliceBudget().toLocaleString() + " tok \xB7 " + d.files + " files (full project ~" + d.originalTokens.toLocaleString() + " tok)";
        if (d.mode === "smart" && d.included) {
          $("ctxMeter").textContent += " \xB7 " + d.included.map((i) => i.path).join(", ");
        }
      }
    }
  }
  if (primerContext) {
    sysContent += "\n\nProject primer (GhostPrimer starter bundle for this project, built in this IDE and verified by the tool's own check):\n" + primerContext;
  }
  if (recallContext) {
    sysContent += "\n\nProject memory (GhostRecall selection" + (recallTaskLabel ? ' for the task "' + recallTaskLabel + '"' : "") + ", exported by the tool itself under the context budget; token counts in it are the tool's estimates):\n" + recallContext;
  }
  const attachedNames = [];
  if (text.includes("@")) {
    try {
      const fr = await fetch("/api/files");
      const fd = await fr.json();
      const known = new Set((fd.files || []).filter((x) => x.type === "file").map((x) => x.path));
      const mentioned = [...new Set(
        [...text.matchAll(/@([\w.\-/]+)/g)].map((m) => m[1]).filter((p) => known.has(p))
      )].slice(0, 2);
      for (const p of mentioned) {
        const r2 = await fetch("/api/file?path=" + encodeURIComponent(p));
        const d2 = await r2.json();
        if (!d2.error && d2.content != null) {
          sysContent += "\nAttached file " + p + ":\n```\n" + d2.content.slice(0, BEHAVIOR.context.fileChars) + "\n```";
          attachedNames.push(p);
        }
      }
    } catch (e) {
    }
  }
  for (const p of pinnedFiles) {
    try {
      const rp = await fetch("/api/file?path=" + encodeURIComponent(p));
      const dp = await rp.json();
      if (!dp.error && dp.content != null) {
        sysContent += "\nPinned file " + p + ":\n```\n" + dp.content.slice(0, BEHAVIOR.context.fileChars) + "\n```";
        attachedNames.push("\u{1F4CC} " + p);
      }
    } catch (e) {
    }
  }
  const selNow = view.state.selection.main;
  if (!selNow.empty && currentFile && settings.attachSelection !== false) {
    const selText = view.state.doc.sliceString(selNow.from, selNow.to).slice(0, 3e3);
    if (selText.trim()) {
      sysContent += "\nSelected code from " + currentFile + ":\n```\n" + selText + "\n```";
      attachedNames.push("selection");
    }
  }
  if (attachedNames.length)
    $("ctxMeter").textContent = "attached: " + attachedNames.join(", ");
  if (settings.repoMap || repoMapOnce) {
    repoMapOnce = false;
    try {
      const mapText = await getRepoMap();
      if (mapText) {
        sysContent += "\n\n" + mapText;
        attachedNames.push("repo map");
        $("ctxMeter").textContent = "attached: " + attachedNames.join(", ");
      }
    } catch (e) {
    }
  }
  ta.value = "";
  clearChatDraft();
  updateChatCount();
  addMsg("YOU", text, true);
  history2.push({ role: "user", content: text });
  maybeAutoName(text);
  saveHistory();
  const ansMax = answerMaxTokens(
    settings.chatLength,
    settings.shortAnswers,
    BEHAVIOR.chat.maxTokens,
    settings.customTokens
  );
  const fitted = msHistoryForModel(
    history2,
    settings.historyTurns,
    {
      ctxTokens: activeModelCtxTokens(),
      systemTokens: msEstTokens(sysContent),
      reserveTokens: ansMax
    }
  );
  if (fitted.trimmed)
    $("ctxMeter").textContent = "context: fitted to the active model's window - " + fitted.dropped + " older message(s) left out of this send (the full conversation is kept)";
  const messages = [
    { role: "system", content: sysContent },
    ...fitted.kept
  ];
  const chatT0 = Date.now();
  const body = addMsg("GHOST", "", true);
  let full = "";
  thermalWarned = false;
  let thermalStopped = false;
  chatAbort = new AbortController();
  const thermTimer = setInterval(() => {
    if (thermalWatchdog() === "stop") {
      thermalStopped = true;
      if (chatAbort) chatAbort.abort();
    }
  }, 8e3);
  const sendBtn = $("chatSend");
  sendBtn.textContent = "\u25A0 Stop";
  sendBtn.onclick = () => {
    if (chatAbort) chatAbort.abort();
  };
  if (settings.attachDiff) {
    try {
      const dr = await fetch("/api/git/diff-all");
      const dg = await dr.json();
      const snip = diffSnippet(dg.diff || "");
      if (snip) sysContent += "\nUncommitted changes (git diff vs HEAD):\n" + snip;
    } catch (e) {
    }
  }
  $("chatLog").setAttribute("aria-live", "off");
  try {
    const r = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: chatAbort.signal,
      body: JSON.stringify({
        messages,
        stream: true,
        max_tokens: ansMax,
        temperature: settings.temperature
      })
    });
    const reader = r.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const data = line.slice(6);
        if (data === "[DONE]") continue;
        try {
          const j = JSON.parse(data);
          const delta = j.choices?.[0]?.delta?.content || "";
          full += delta;
          body.textContent = full;
          const logS = $("chatLog");
          if (shouldChatScroll(
            settings.autoScroll,
            isNearBottom(
              logS.scrollTop,
              logS.clientHeight,
              logS.scrollHeight
            )
          ))
            logS.scrollTop = logS.scrollHeight;
        } catch (e) {
        }
      }
    }
  } catch (e) {
    if (e && e.name === "AbortError") {
      full += "\n\n(stopped)";
    } else {
      full = full || "(error talking to the model: " + e + ")";
    }
  }
  clearInterval(thermTimer);
  if (thermalStopped)
    addMsg("SYSTEM", "\u{1F321} Generation stopped: the device reached severe heat. Let it cool, then ask again. (Thermal guard, Roadmap G40.)");
  chatAbort = null;
  sendBtn.textContent = "Send";
  sendBtn.onclick = sendChat;
  renderRich(body, full);
  const stats = genStats(full.length, Date.now() - chatT0);
  if (stats) {
    $("ctxMeter").textContent = stats;
    const lr = lastRunText(
      stats,
      settings.temperature,
      ansMax
    );
    $("lastRun").textContent = lr;
    try {
      localStorage.setItem("ghostide-lastrun", lr);
    } catch (e) {
    }
  }
  history2.push({ role: "assistant", content: full });
  saveHistory();
  notifyDone(
    "Ghost answered",
    "Your chat reply is ready.",
    chatT0
  );
  $("chatLog").setAttribute("aria-live", "polite");
  a11yAnnounce("Ghost answered. Your chat reply is ready.");
}
var chatAbort = null;
window.addEventListener("beforeunload", (e) => {
  if (chatAbort) {
    e.preventDefault();
    e.returnValue = "";
  }
});
$("chatSend").onclick = sendChat;
$("chatText").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.shiftKey) return;
  if (settings.sendKey === "ctrl" && !(e.ctrlKey || e.metaKey)) return;
  e.preventDefault();
  sendChat();
});
$("runBtn").onclick = async () => {
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  if (dirty) await saveFile();
  $("runPane").classList.remove("hidden");
  $("runTitle").textContent = "Running " + currentFile + " \u2026";
  $("runOut").textContent = "";
  const pb = $("runProblems");
  if (pb) pb.textContent = "";
  const d = await postJson("/api/run", { path: currentFile });
  if (d.error) {
    $("runTitle").textContent = "Run unavailable";
    $("runOut").textContent = d.error + "\n\n(Runs are local and unsandboxed: your machine, your code.)";
    return;
  }
  $("runTitle").textContent = jsRunTitle(d);
  $("runOut").textContent = (d.stdout || "") + (d.stderr ? "\n\u2014 stderr \u2014\n" + d.stderr : "") || "(no output)";
  tourObserve({
    type: "run",
    file: currentFile,
    code: d.code,
    text: (d.stderr || "") + (d.stdout || "")
  });
  const runContent = view.state.doc.toString();
  if (d.code !== 0) {
    const banner = emBannerFor(
      d.stderr || d.stdout || "",
      currentFile,
      runContent
    );
    if (banner) $("runOut").textContent = banner + $("runOut").textContent;
  } else {
    emRecordClean(currentFile, runContent);
  }
};
$("runClose").onclick = () => $("runPane").classList.add("hidden");
var lastGitStatus = null;
var gitCopyBtn = $("gitCopyStatus");
if (gitCopyBtn)
  gitCopyBtn.onclick = async () => {
    const d = lastGitStatus;
    if (!d || !d.repo) {
      alert("No git status loaded yet - open the Git panel first.");
      return;
    }
    const line = "On branch " + (d.branch || "?") + (d.ahead ? ", " + d.ahead + " ahead" : "") + (d.behind ? ", " + d.behind + " behind" : "") + ": " + (d.changes || []).length + " uncommitted change(s)" + /* Cycle 7 I18: the stash depth joins the
       one-line summary. */
    (d.stash ? ", " + d.stash + " stashed" : "") + ".";
    try {
      await navigator.clipboard.writeText(line);
      gitCopyBtn.textContent = "\u2713";
      setTimeout(() => {
        gitCopyBtn.textContent = "\u{1F4CB}";
      }, 1200);
    } catch (e) {
      alert("Clipboard was not available here.");
    }
  };
async function branchAct(action, name, extra) {
  const out = $("branchOut");
  const d = await postJson(
    "/api/git/branch",
    Object.assign({ action, name }, extra || {})
  );
  if (d.error) {
    if (out) out.textContent = d.error;
    return;
  }
  if (out) out.textContent = "";
  const nm = $("branchName");
  if (nm) nm.value = "";
  refreshGit();
}
async function renderBranches() {
  const box = $("branchList");
  if (!box) return;
  try {
    const r = await fetch("/api/git/branches");
    const d = await r.json();
    box.textContent = "";
    for (const b of d.branches || []) {
      const row = document.createElement("div");
      row.className = "gitRow";
      const label = document.createElement("span");
      label.textContent = (b.current ? "\u25CF " : "") + b.name + " ";
      if (b.current) {
        const tag = document.createElement("em");
        tag.textContent = "current";
        label.appendChild(tag);
      }
      row.appendChild(label);
      if (!b.current) {
        const sw = document.createElement("button");
        sw.textContent = "Switch";
        sw.onclick = () => branchAct("switch", b.name);
        row.appendChild(sw);
        const del = document.createElement("button");
        del.textContent = "Delete";
        del.onclick = () => {
          if (confirm("Delete branch " + b.name + "?"))
            branchAct("delete", b.name);
        };
        row.appendChild(del);
      }
      box.appendChild(row);
    }
    if (!(d.branches || []).length)
      box.textContent = "(no branches)";
  } catch (e) {
  }
}
var branchCreateBtn = $("branchCreate");
if (branchCreateBtn)
  branchCreateBtn.onclick = () => {
    const nm = $("branchName").value.trim();
    if (nm) branchAct("create", nm);
  };
var branchCreateSwitchBtn = $("branchCreateSwitch");
if (branchCreateSwitchBtn)
  branchCreateSwitchBtn.onclick = () => {
    const nm = $("branchName").value.trim();
    if (nm) branchAct("create", nm, { switch: true });
  };
var branchChipEl = $("branchChip");
if (branchChipEl)
  branchChipEl.onclick = () => {
    const vg = $("viewGit");
    if (vg) vg.click();
  };
async function stashAct(action, index) {
  const out = $("stashOut");
  const body = { action };
  if (index !== void 0) body.index = index;
  if (action === "push")
    body.untracked = !!($("stashUntracked") && $("stashUntracked").checked);
  const d = await postJson("/api/git/stash", body);
  if (d.error) {
    if (out) out.textContent = d.error;
    return;
  }
  if (out) out.textContent = "";
  refreshGit();
}
async function renderStashes() {
  const box = $("stashList");
  if (!box) return;
  try {
    const r = await fetch("/api/git/stash");
    const d = await r.json();
    const entries = d.entries || [];
    const cnt = $("stashCount");
    if (cnt) cnt.textContent = entries.length ? "(" + entries.length + ")" : "";
    box.textContent = "";
    if (!entries.length) {
      box.textContent = "(nothing stashed)";
      return;
    }
    for (const e of entries) {
      const row = document.createElement("div");
      row.className = "gitRow";
      const label = document.createElement("span");
      label.textContent = e.ref + " " + e.message;
      row.appendChild(label);
      const ap = document.createElement("button");
      ap.textContent = "Apply";
      ap.onclick = () => stashAct("apply", e.index);
      row.appendChild(ap);
      const pop = document.createElement("button");
      pop.textContent = "Pop";
      pop.onclick = () => {
        if (confirm("Apply and remove " + e.ref + "?"))
          stashAct("pop", e.index);
      };
      row.appendChild(pop);
      const dr = document.createElement("button");
      dr.textContent = "Drop";
      dr.onclick = () => {
        if (confirm("Drop " + e.ref + " for good?"))
          stashAct("drop", e.index);
      };
      row.appendChild(dr);
      box.appendChild(row);
    }
  } catch (e) {
  }
}
var stashPushBtn = $("stashPush");
if (stashPushBtn)
  stashPushBtn.onclick = () => stashAct("push");
async function tagAct(action, name, hash2) {
  const out = $("tagOut");
  const body = { action, name };
  if (hash2) body.hash = hash2;
  const d = await postJson("/api/git/tag", body);
  if (d.error) {
    if (out) out.textContent = d.error;
    return false;
  }
  if (out) out.textContent = "";
  const nm = $("tagName");
  if (nm) nm.value = "";
  refreshGit();
  return true;
}
async function renderTags() {
  const box = $("tagList");
  if (!box) return;
  try {
    const r = await fetch("/api/git/tags");
    const d = await r.json();
    box.textContent = "";
    if (!(d.tags || []).length) {
      box.textContent = "(no tags)";
      return;
    }
    for (const t of d.tags) {
      const row = document.createElement("div");
      row.className = "gitRow";
      const label = document.createElement("span");
      label.textContent = "\u{1F3F7} " + t.name + " ";
      const tag = document.createElement("em");
      tag.textContent = t.target || "";
      label.appendChild(tag);
      row.appendChild(label);
      const del = document.createElement("button");
      del.textContent = "Delete";
      del.onclick = () => {
        if (confirm("Delete tag " + t.name + "?"))
          tagAct("delete", t.name);
      };
      row.appendChild(del);
      box.appendChild(row);
    }
  } catch (e) {
  }
}
var tagCreateBtn = $("tagCreate");
if (tagCreateBtn)
  tagCreateBtn.onclick = () => {
    const nm = $("tagName").value.trim();
    if (nm) tagAct("create", nm);
  };
var gitAmendBtn = $("gitAmend");
if (gitAmendBtn)
  gitAmendBtn.onclick = async () => {
    const msg = $("commitMsg").value.trim();
    if (!confirm("Amend the last commit? Staged changes fold into it" + (msg ? ', and its message becomes "' + msg + '"' : ", keeping its message") + "."))
      return;
    const d = await postJson(
      "/api/git/amend",
      { message: msg }
    );
    if (d.error) {
      alert(d.error);
      return;
    }
    $("commitMsg").value = "";
    refreshGit();
  };
async function refreshGit() {
  refreshGhRemote();
  const box = $("gitChanges");
  if (!box) return;
  try {
    const r = await fetch("/api/git/status");
    const d = await r.json();
    lastGitStatus = d;
    if (!d.repo) {
      $("gitBranch").textContent = "";
      $("gitLog").textContent = "";
      const bl = $("branchList");
      if (bl) bl.textContent = "";
      const sl = $("stashList");
      if (sl) sl.textContent = "";
      const sc = $("stashCount");
      if (sc) sc.textContent = "";
      const tl = $("tagList");
      if (tl) tl.textContent = "";
      const msn = $("gitMergeState");
      if (msn) msn.textContent = "";
      $("gitAiMsg").disabled = true;
      $("branchChip").classList.add("hidden");
      box.innerHTML = "";
      const note = document.createElement("div");
      note.textContent = d.error || "Not a git repo.";
      box.appendChild(note);
      const initBtn = document.createElement("button");
      initBtn.textContent = "Init repo here";
      initBtn.onclick = async () => {
        const r2 = await postJson("/api/git/init", {});
        if (r2.error) alert(r2.error);
        refreshGit();
      };
      box.appendChild(initBtn);
      return;
    }
    $("gitBranch").textContent = (d.branch || "") + (d.ahead ? " \u2191" + d.ahead : "") + (d.behind ? " \u2193" + d.behind : "");
    gitDirtyPaths.clear();
    for (const c of d.changes || [])
      if (c.path) gitDirtyPaths.add(c.path);
    const scopeEl = $("gitScopeLine");
    if (scopeEl)
      scopeEl.textContent = d.scope_line ? "Last Scope: " + d.scope_line : "";
    const msEl = $("gitMergeState");
    if (msEl) {
      const msNames = {
        "merge": "Merge",
        "rebase": "Rebase",
        "cherry-pick": "Cherry-pick",
        "revert": "Revert"
      };
      const nConf = (d.conflicts || []).length;
      if (d.mergeState && nConf) {
        msEl.textContent = "\u26A0 " + (msNames[d.mergeState] || "Operation") + " in progress: " + nConf + " conflicted file" + (nConf === 1 ? "" : "s") + " to resolve below.";
      } else if (d.mergeState === "merge") {
        msEl.textContent = "Merge in progress: all conflicts resolved, ready to commit.";
      } else if (d.mergeState === "rebase") {
        msEl.textContent = "Rebase in progress: all conflicts resolved. Next step: run git rebase --continue in a terminal.";
      } else if (d.mergeState === "cherry-pick") {
        msEl.textContent = "Cherry-pick in progress: all conflicts resolved, ready to commit (or git cherry-pick --continue in a terminal).";
      } else if (d.mergeState === "revert") {
        msEl.textContent = "Revert in progress: all conflicts resolved, ready to commit.";
      } else {
        msEl.textContent = "";
      }
    }
    renderWorktrees();
    renderBranches();
    renderStashes();
    renderTags();
    $("gitAiMsg").disabled = false;
    if (d.branch) {
      $("branchChip").textContent = "\u2387 " + d.branch;
      $("branchChip").classList.remove("hidden");
    }
    box.innerHTML = "";
    if (!d.changes.length) {
      box.textContent = "Clean - nothing changed.";
      return;
    }
    for (const c of d.changes) {
      const row = document.createElement("div");
      row.className = "gitRow";
      const staged = c.index !== " " && c.index !== "?";
      const untracked = c.index === "?" && c.worktree === "?";
      const conflicted = c.index === "U" || c.worktree === "U" || c.index === "A" && c.worktree === "A" || c.index === "D" && c.worktree === "D";
      const label = document.createElement("span");
      label.textContent = c.path + " ";
      const tag = document.createElement("em");
      tag.textContent = conflicted ? "conflict" : untracked ? "untracked" : staged ? "staged" : "modified";
      label.appendChild(tag);
      row.appendChild(label);
      if (conflicted) {
        const rsb = document.createElement("button");
        rsb.textContent = "Resolve";
        rsb.onclick = () => openConflict(c.path);
        row.appendChild(rsb);
        box.appendChild(row);
        continue;
      }
      if (!staged) {
        const b = document.createElement("button");
        b.textContent = "Stage";
        b.onclick = async () => {
          await postJson("/api/git/stage", { path: c.path });
          refreshGit();
        };
        row.appendChild(b);
      }
      const db = document.createElement("button");
      db.textContent = "Diff";
      db.onclick = () => showDiff(c.path);
      row.appendChild(db);
      if (!untracked) {
        const rb = document.createElement("button");
        rb.textContent = "Revert";
        rb.title = "Discard this file's uncommitted changes";
        rb.onclick = async () => {
          if (!confirm("Discard all uncommitted changes to " + c.path + "? This cannot be undone.")) return;
          const d2 = await postJson(
            "/api/git/checkout",
            { path: c.path }
          );
          if (d2.error) {
            alert(d2.error);
            return;
          }
          if (c.path === currentFile) reloadCurrentFromDisk();
          refreshGit();
          loadFiles();
        };
        row.appendChild(rb);
      }
      box.appendChild(row);
    }
    try {
      const lr = await fetch("/api/git/log");
      const ld = await lr.json();
      if (ld.commits && ld.commits.length) {
        const gl = $("gitLog");
        gl.textContent = "";
        const gh = document.createElement("div");
        gh.textContent = "Recent commits (tap to view):";
        gl.appendChild(gh);
        for (const c of ld.commits) {
          const row = document.createElement("div");
          row.className = "findRow";
          row.textContent = c.hash + "  " + c.subject;
          row.onclick = async () => {
            const box2 = studioPanel("Commit " + c.hash);
            try {
              const sd = await (await fetch(
                "/api/git/show?hash=" + encodeURIComponent(c.hash)
              )).json();
              const pre = document.createElement("pre");
              pre.textContent = sd.error || sd.output || "(empty commit)";
              box2.textContent = "";
              box2.appendChild(pre);
              if (!sd.error) {
                const tb = document.createElement("button");
                tb.className = "ghostbtn";
                tb.textContent = "\u{1F3F7} Tag this commit";
                tb.onclick = async () => {
                  const nm = prompt("Tag name for " + c.hash + ":");
                  if (!nm) return;
                  const ok = await tagAct(
                    "create",
                    nm.trim(),
                    c.hash
                  );
                  if (ok) tb.textContent = "\u{1F3F7} Tagged \u2713";
                };
                box2.appendChild(tb);
              }
            } catch (e) {
              box2.textContent = "Could not reach the server.";
            }
          };
          gl.appendChild(row);
        }
      } else {
        $("gitLog").textContent = "";
      }
    } catch (e) {
      $("gitLog").textContent = "";
    }
  } catch (e) {
    box.textContent = "git unavailable";
  }
}
async function showDiff(path) {
  pendingRefactor = null;
  $("diffApply").classList.add("hidden");
  $("diffDiscard").classList.add("hidden");
  const r = await fetch("/api/git/diff?path=" + encodeURIComponent(path));
  const d = await r.json();
  $("diffTitle").textContent = "Diff: " + path;
  $("diffOut").textContent = d.error || d.diff || "(no diff - file may be untracked)";
  $("diffPanel").classList.remove("hidden");
  renderHunks(path);
}
$("diffClose").onclick = () => $("diffPanel").classList.add("hidden");
async function renderHunks(path) {
  const box = $("diffHunks");
  if (!box) return;
  box.textContent = "";
  for (const area of ["worktree", "index"]) {
    let d = null;
    try {
      const r = await fetch("/api/git/hunks?path=" + encodeURIComponent(path) + "&area=" + area);
      d = await r.json();
    } catch (e) {
      d = null;
    }
    if (!d || d.error) continue;
    if (d.binary) {
      if (area === "worktree") {
        const note = document.createElement("div");
        note.className = "dim";
        note.textContent = "Binary file: hunk staging does not apply. Use the file-level Stage button in the Git panel.";
        box.appendChild(note);
      }
      continue;
    }
    if (!d.hunks.length) continue;
    const head = document.createElement("div");
    head.className = "dim";
    head.textContent = area === "worktree" ? "Unstaged hunks" : "Staged hunks";
    box.appendChild(head);
    for (const h of d.hunks) {
      const block = document.createElement("div");
      block.className = "hunkBlock";
      const hrow = document.createElement("div");
      hrow.className = "hunkHead";
      const hlab = document.createElement("span");
      hlab.textContent = h.header;
      hrow.appendChild(hlab);
      if (area === "worktree") {
        const sb = document.createElement("button");
        sb.textContent = "Stage hunk";
        sb.onclick = () => applyHunks(path, d, [h.index], "stage");
        hrow.appendChild(sb);
        const db = document.createElement("button");
        db.textContent = "Discard hunk";
        db.onclick = () => {
          if (!confirm("Discard these changes? This cannot be undone from here")) return;
          applyHunks(path, d, [h.index], "discard");
        };
        hrow.appendChild(db);
      } else {
        const ub = document.createElement("button");
        ub.textContent = "Unstage hunk";
        ub.onclick = () => applyHunks(path, d, [h.index], "unstage");
        hrow.appendChild(ub);
      }
      block.appendChild(hrow);
      const pre = document.createElement("pre");
      pre.textContent = h.text;
      block.appendChild(pre);
      box.appendChild(block);
    }
  }
}
async function applyHunks(path, d, indices, action) {
  const selected = {};
  for (const i of indices) {
    const h = d.hunks.find((x) => x.index === i);
    if (h) selected[i] = h.sha;
  }
  const r = await postJson("/api/git/hunks/apply", {
    path,
    area: d.area,
    action,
    hunks: indices,
    expect: { headers: d.headers, selected }
  });
  if (r.error) alert(r.error);
  showDiff(path);
  refreshGit();
  loadFiles();
}
var conflictPath = null;
function splitConflictBlocks(text) {
  const lines = text.split("\n");
  const segs = [];
  let buf = [];
  let i = 0;
  const flush = () => {
    if (buf.length) {
      segs.push({ kind: "text", text: buf.join("\n") });
      buf = [];
    }
  };
  while (i < lines.length) {
    if (lines[i].startsWith("<<<<<<<")) {
      const raw = [lines[i]];
      const ours = [];
      const base = [];
      const theirs = [];
      let side = 0;
      i++;
      let closed = false;
      while (i < lines.length) {
        const ln = lines[i];
        raw.push(ln);
        i++;
        if (ln.startsWith(">>>>>>>")) {
          closed = true;
          break;
        }
        if (ln.startsWith("|||||||") && side === 0) {
          side = 1;
          continue;
        }
        if (ln.startsWith("=======") && side < 2) {
          side = 2;
          continue;
        }
        if (side === 0) ours.push(ln);
        else if (side === 1) base.push(ln);
        else if (side === 2) theirs.push(ln);
      }
      if (!closed) {
        buf.push.apply(buf, raw);
        break;
      }
      flush();
      segs.push({
        kind: "conflict",
        ours: ours.join("\n"),
        base: base.join("\n"),
        theirs: theirs.join("\n"),
        raw: raw.join("\n")
      });
    } else {
      buf.push(lines[i]);
      i++;
    }
  }
  flush();
  return segs;
}
function countConflictBlocks(text) {
  return splitConflictBlocks(text).filter((s) => s.kind === "conflict").length;
}
function renderConflictBlocks() {
  const box = $("conflictBlocks");
  if (!box) return;
  box.textContent = "";
  const segs = splitConflictBlocks(
    $("conflictResult").value
  );
  const blocks = segs.map((s, idx) => ({ s, idx })).filter((x) => x.s.kind === "conflict");
  blocks.forEach((x, n) => {
    const row = document.createElement("div");
    row.className = "conflictRow";
    const lab = document.createElement("span");
    lab.textContent = "Conflict " + (n + 1) + " of " + blocks.length + ":";
    row.appendChild(lab);
    const choices = [
      ["Use ours", "ours"],
      ["Use theirs", "theirs"],
      ["Use both (ours first)", "ours-theirs"],
      ["Use both (theirs first)", "theirs-ours"]
    ];
    for (const pair of choices) {
      const b = document.createElement("button");
      b.textContent = pair[0];
      b.onclick = () => applyConflictChoice(x.idx, pair[1]);
      row.appendChild(b);
    }
    box.appendChild(row);
  });
  updateConflictCount();
  renderConflictCards();
}
function applyConflictChoice(segIdx, choice) {
  const ta = $("conflictResult");
  const segs = splitConflictBlocks(ta.value);
  const seg = segs[segIdx];
  if (!seg || seg.kind !== "conflict") {
    $("conflictMsg").textContent = "That conflict block is no longer in the result; the list has been refreshed.";
    renderConflictBlocks();
    return;
  }
  let repl;
  if (choice === "ours") repl = seg.ours;
  else if (choice === "theirs") repl = seg.theirs;
  else {
    const parts = choice === "ours-theirs" ? [seg.ours, seg.theirs] : [seg.theirs, seg.ours];
    repl = parts.filter((s) => s !== "").join("\n");
  }
  segs[segIdx] = { kind: "text", text: repl };
  ta.value = segs.map((s) => s.kind === "text" ? s.text : s.raw).join("\n");
  renderConflictBlocks();
}
function updateConflictCount() {
  const ta = $("conflictResult");
  const el = $("conflictCount");
  if (!ta || !el) return;
  const n = countConflictBlocks(ta.value);
  el.textContent = "Conflicts remaining: " + n;
  const msg = $("conflictMsg");
  if (msg) {
    msg.textContent = n ? "Saving is blocked while conflict markers remain, unless you override on the save prompt (a hand-resolved file can legitimately contain marker-like text)." : "";
  }
}
var conflictTotal = 0;
var conflictCardSeg = -1;
function renderConflictCards() {
  const box = $("conflictCards");
  if (!box) return;
  box.textContent = "";
  if (!conflictPath || !conflictTotal) return;
  const ta = $("conflictResult");
  const segs = splitConflictBlocks(ta.value);
  const prog = cardProgress(conflictTotal, segs);
  const head = document.createElement("div");
  head.className = "conflictCardHead";
  const title = document.createElement("span");
  if (!prog.remaining) {
    title.textContent = "All " + prog.total + " conflicts resolved";
    head.appendChild(title);
    box.appendChild(head);
    const done = document.createElement("div");
    done.className = "dim";
    done.textContent = "Save the result to stage it. Nothing is committed until you commit it.";
    box.appendChild(done);
    conflictCardSeg = -1;
    return;
  }
  if (conflictCardSeg < 0 || !segs[conflictCardSeg] || segs[conflictCardSeg].kind !== "conflict")
    conflictCardSeg = nextConflictSeg(segs, 0);
  const segIdx = conflictCardSeg;
  const seg = segs[segIdx];
  title.textContent = "Conflict " + (prog.resolved + 1) + " of " + prog.total;
  head.appendChild(title);
  const left = document.createElement("span");
  left.className = "dim";
  left.textContent = prog.remaining + " remaining";
  head.appendChild(left);
  box.appendChild(head);
  const card = document.createElement("div");
  card.className = "conflictCard";
  const sections = [
    [
      "Ours (current branch)",
      seg.ours === "" ? "(empty)" : seg.ours
    ],
    [
      "Base (common ancestor)",
      seg.base ? seg.base : "(no base recorded for this block)"
    ],
    [
      "Theirs (incoming)",
      seg.theirs === "" ? "(empty)" : seg.theirs
    ]
  ];
  for (const pair of sections) {
    const lab = document.createElement("div");
    lab.className = "dim";
    lab.textContent = pair[0];
    card.appendChild(lab);
    const pre = document.createElement("pre");
    pre.className = "conflictCardPre";
    pre.textContent = pair[1];
    card.appendChild(pre);
  }
  const btns = document.createElement("div");
  btns.className = "conflictCardBtns";
  const choices = [
    ["Use ours", "ours"],
    ["Use theirs", "theirs"],
    ["Use both (ours first)", "ours-theirs"],
    ["Use both (theirs first)", "theirs-ours"]
  ];
  for (const pair of choices) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = pair[0];
    b.onclick = () => {
      applyConflictChoice(segIdx, pair[1]);
      conflictCardSeg = nextConflictSeg(
        splitConflictBlocks(ta.value),
        segIdx
      );
    };
    btns.appendChild(b);
  }
  card.appendChild(btns);
  const nav = document.createElement("div");
  nav.className = "conflictCardBtns";
  const idxs = conflictSegIndices(segs);
  const pos = idxs.indexOf(segIdx);
  const prev = document.createElement("button");
  prev.type = "button";
  prev.textContent = "Previous";
  prev.disabled = idxs.length < 2;
  prev.onclick = () => {
    conflictCardSeg = idxs[(pos - 1 + idxs.length) % idxs.length];
    renderConflictCards();
  };
  const next = document.createElement("button");
  next.type = "button";
  next.textContent = "Next";
  next.disabled = idxs.length < 2;
  next.onclick = () => {
    conflictCardSeg = idxs[(pos + 1) % idxs.length];
    renderConflictCards();
  };
  nav.appendChild(prev);
  nav.appendChild(next);
  card.appendChild(nav);
  box.appendChild(card);
}
async function openConflict(path) {
  let d = null;
  try {
    const r = await fetch("/api/git/conflict?path=" + encodeURIComponent(path));
    d = await r.json();
  } catch (e) {
    d = null;
  }
  if (!d || d.error) {
    alert(d && d.error || "Could not load the conflict.");
    return;
  }
  conflictPath = path;
  conflictTotal = countConflictBlocks(d.working || "");
  conflictCardSeg = -1;
  $("conflictTitle").textContent = "Resolve conflict: " + path;
  $("conflictBase").textContent = d.base == null ? "(no base version in this conflict)" : d.base;
  $("conflictOurs").textContent = d.ours == null ? "(no version on the current branch)" : d.ours;
  $("conflictTheirs").textContent = d.theirs == null ? "(no incoming version)" : d.theirs;
  $("conflictResult").value = d.working || "";
  $("conflictPanel").classList.remove("hidden");
  renderConflictBlocks();
}
$("conflictClose").onclick = () => $("conflictPanel").classList.add("hidden");
$("conflictResult").addEventListener("input", () => {
  renderConflictBlocks();
});
$("conflictSave").onclick = async () => {
  if (!conflictPath) return;
  const text = $("conflictResult").value;
  const n = countConflictBlocks(text);
  if (n > 0) {
    if (!confirm(n + " conflict block" + (n === 1 ? " is" : "s are") + " still in the result. Save anyway? Only do this if the file is meant to contain marker-like text.")) {
      $("conflictMsg").textContent = "Not saved: " + n + " conflict block" + (n === 1 ? "" : "s") + " remain. Resolve them above or edit the result by hand.";
      return;
    }
  }
  const d = await postJson(
    "/api/git/conflict/resolve",
    { path: conflictPath, content: text }
  );
  if (d.error) {
    alert(d.error);
    return;
  }
  $("conflictPanel").classList.add("hidden");
  if (conflictPath === currentFile)
    reloadCurrentFromDisk();
  conflictPath = null;
  refreshGit();
  loadFiles();
};
function ghToken() {
  if (gitAccountsBridge(window.GhostNative)) return "";
  const el = $("ghToken");
  return el ? el.value.trim() : "";
}
function ghSay(text) {
  const out = $("ghOut");
  if (out) out.textContent = text || "";
}
async function ghPost(path, extra) {
  ghSay("working...");
  const r = await postJson(
    path,
    Object.assign({ token: ghToken() }, extra || {})
  );
  if (r.error) {
    ghSay("Error: " + r.error);
    return null;
  }
  ghSay(r.output || "Done.");
  return r;
}
async function refreshGhRemote() {
  const info = $("ghRemoteInfo");
  if (!info) return;
  try {
    const r = await fetch("/api/git/remote");
    const d = await r.json();
    if (!d.repo || !d.remotes || !d.remotes.length) {
      info.textContent = "No remote set on this repo yet.";
      return;
    }
    info.textContent = d.remotes.map(function(x) {
      return x.name + ": " + (x.url || "(no url)");
    }).join("  ");
    const origin = d.remotes.filter(function(x) {
      return x.name === "origin";
    })[0] || d.remotes[0];
    const urlEl = $("ghRemoteUrl");
    if (origin && urlEl && !urlEl.value) urlEl.value = origin.url;
  } catch (e) {
  }
}
(function wireGhConnect() {
  const tok = $("ghToken");
  if (!tok) return;
  if (gitAccountsBridge(window.GhostNative)) {
    tok.classList.add("hidden");
    const note = $("ghTokenNote");
    if (note) note.classList.remove("hidden");
  } else {
    try {
      tok.value = localStorage.getItem("ghostide-gh-token") || "";
    } catch (e) {
    }
    tok.addEventListener("change", function() {
      try {
        localStorage.setItem("ghostide-gh-token", tok.value.trim());
      } catch (e) {
      }
    });
  }
  $("ghSaveRemote").onclick = async () => {
    const url = $("ghRemoteUrl").value.trim();
    if (!validRemoteUrl(url)) {
      ghSay("Paste a remote URL first.");
      return;
    }
    const r = await ghPost(
      "/api/git/remote-set",
      { name: "origin", url }
    );
    if (r) {
      ghSay("Remote saved.");
      refreshGhRemote();
    }
  };
  $("ghClone").onclick = async () => {
    const url = $("ghRemoteUrl").value.trim();
    if (!validRemoteUrl(url)) {
      ghSay("Paste a repo URL to clone first.");
      return;
    }
    const dir = prompt(
      "Clone into folder:",
      repoNameFromUrl(url)
    );
    if (!dir) return;
    const fullEl = $("ghFullClone");
    const r = await ghPost(
      "/api/git/clone",
      cloneRequestBody(
        url,
        dir.trim(),
        !!(fullEl && fullEl.checked)
      )
    );
    if (r) {
      loadFiles();
      refreshGit();
    }
  };
  $("ghFetch").onclick = async () => {
    await ghPost("/api/git/fetch", {});
  };
  $("ghPull").onclick = async () => {
    const r = await ghPost("/api/git/pull", {});
    if (r) {
      loadFiles();
      refreshGit();
    }
  };
  $("ghPush").onclick = async () => {
    const r = await ghPost("/api/git/push", {});
    if (r) refreshGit();
  };
})();
var gitAcctMigrated = false;
function gitAcctHost() {
  const el = $("gitAcctHost");
  const h = el ? el.value.trim() : "";
  return h || "github.com";
}
function refreshGitAcctStatus() {
  const el = $("gitAcctStatus");
  if (!el) return;
  if (!gitAccountsBridge(window.GhostNative)) return;
  const host = gitAcctHost();
  let msg;
  try {
    msg = window.GhostNative.hasGitToken(host) ? "Token saved for " + host + "." : "No token saved for " + host + ".";
  } catch (e) {
    msg = "Secure token storage is not available.";
  }
  if (gitAcctMigrated)
    msg += " Your previously saved token was moved here from the Git panel.";
  el.textContent = msg;
}
function initGitAccounts() {
  const sec = $("gitAcctAndroid");
  if (!sec) return;
  const note = $("gitAcctDesktopNote");
  if (!gitAccountsBridge(window.GhostNative)) {
    sec.classList.add("hidden");
    if (note) note.classList.remove("hidden");
    return;
  }
  if (note) note.classList.add("hidden");
  try {
    const legacy = localStorage.getItem("ghostide-gh-token");
    if (legacy && legacy.trim()) {
      if (window.GhostNative.saveGitToken(
        "github.com",
        legacy.trim()
      )) {
        gitAcctMigrated = true;
        const tok = $("ghToken");
        if (tok) tok.value = "";
      }
    }
    if (legacy !== null)
      localStorage.removeItem("ghostide-gh-token");
  } catch (e) {
  }
  const save = $("gitAcctSave");
  if (save) save.onclick = () => {
    const fld = $("gitAcctToken");
    const token = fld ? fld.value.trim() : "";
    if (!token) {
      $("gitAcctStatus").textContent = "Paste a token first.";
      return;
    }
    let okSave = false;
    try {
      okSave = window.GhostNative.saveGitToken(
        gitAcctHost(),
        token
      );
    } catch (e) {
      okSave = false;
    }
    if (fld) fld.value = "";
    if (!okSave) {
      $("gitAcctStatus").textContent = "That token could not be saved. Check the host name and try again.";
      return;
    }
    refreshGitAcctStatus();
  };
  const remove = $("gitAcctRemove");
  if (remove) remove.onclick = () => {
    try {
      window.GhostNative.removeGitToken(gitAcctHost());
    } catch (e) {
    }
    refreshGitAcctStatus();
  };
  const hostEl = $("gitAcctHost");
  if (hostEl) hostEl.addEventListener(
    "change",
    refreshGitAcctStatus
  );
  refreshGitAcctStatus();
}
initGitAccounts();
$("commitBtn").onclick = async () => {
  const msg = $("commitMsg").value.trim();
  if (!msg) {
    alert("Write a commit message first.");
    return;
  }
  try {
    const rr = await fetch("/api/git/diff-all");
    const rd = await rr.json();
    if (rd.diff) {
      const dismissed = reviewDismissed();
      const secrets = reviewDiff(rd.diff).filter((f) => f.kind === "secret" && !dismissed.has(f.id));
      if (secrets.length && !confirm("\u26A0 " + secrets.length + " possible secret(s) in this commit:\n" + secrets.map((s) => s.file + ":" + s.line).join("\n") + "\n\nCommit anyway?")) {
        openReview();
        return;
      }
    }
  } catch (e) {
  }
  const d = await postJson("/api/git/commit", { message: msg });
  if (d.error) {
    alert(d.error);
    return;
  }
  $("commitMsg").value = "";
  addMsg("SYSTEM", "Committed: " + d.output);
  refreshGit();
};
var wsRecents = JSON.parse(
  localStorage.getItem("ghostide-recent-workspaces") || "[]"
);
async function refreshWsLabel() {
  try {
    const r = await fetch("/api/workspace");
    const d = await r.json();
    $("wsPath").textContent = "\u{1F4C2} " + (d.workspace || "");
    $("wsPath").title = d.workspace || "";
    const scope = d.workspace || "on-device";
    if (scope !== historyScope) {
      historyScope = scope;
      loadSessions();
      loadHistory();
    }
    return d.workspace;
  } catch (e) {
    return null;
  }
}
$("wsBtn").onclick = async () => {
  const cur = await refreshWsLabel();
  if (cur === "on-device") {
    alert("On the phone, the workspace is the app's own folder. Use Import / Export in the app menu to move files.");
    return;
  }
  const m = $("wsMenu");
  m.innerHTML = "";
  const open = document.createElement("button");
  open.textContent = "Open folder\u2026";
  open.onclick = () => {
    m.classList.add("hidden");
    const p = prompt("Folder path to open as workspace:", cur || "");
    if (p) switchWorkspace(p);
  };
  m.appendChild(open);
  for (const p of wsRecents) {
    if (p === cur) continue;
    const b = document.createElement("button");
    b.textContent = p;
    b.onclick = () => {
      m.classList.add("hidden");
      switchWorkspace(p);
    };
    m.appendChild(b);
  }
  m.classList.toggle("hidden");
};
document.addEventListener("click", (e) => {
  const m = $("wsMenu");
  if (!m.classList.contains("hidden") && !m.contains(e.target) && e.target.id !== "wsBtn")
    m.classList.add("hidden");
});
async function switchWorkspace(p, quiet) {
  const d = await postJson("/api/workspace", { path: p });
  if (d.error) {
    if (!quiet) alert(d.error);
    return false;
  }
  wsRecents = [
    d.workspace,
    ...wsRecents.filter((x) => x !== d.workspace)
  ].slice(0, 6);
  localStorage.setItem(
    "ghostide-recent-workspaces",
    JSON.stringify(wsRecents)
  );
  pushLauncherState();
  if (splitFile) closeSplit();
  tabOrder.length = 0;
  tabStates.clear();
  tabDirty.clear();
  currentFile = null;
  dirty = false;
  view.setState(EditorState.create({
    doc: "// Workspace: " + d.workspace + "\n",
    extensions: baseExtensions(null)
  }));
  $("currentFile").textContent = "no file open";
  setSaveState("");
  renderTabs();
  refreshWsLabel();
  loadFiles();
  refreshTrustUI(true);
  return true;
}
function shortcutBaseName(p) {
  if (!p) return "";
  const parts = String(p).split("/").filter((x) => x.length);
  return parts.length ? parts[parts.length - 1] : String(p);
}
function shortcutParseTarget(raw) {
  if (!raw) return null;
  if (raw === "newfile") return { kind: "newfile" };
  if (raw.indexOf("ws:") === 0 && raw.length > 3)
    return { kind: "workspace", path: raw.slice(3) };
  return null;
}
function shortcutDropRecent(path) {
  const before = wsRecents.length;
  wsRecents = wsRecents.filter((x) => x !== path);
  if (wsRecents.length === before) return false;
  try {
    localStorage.setItem(
      "ghostide-recent-workspaces",
      JSON.stringify(wsRecents)
    );
  } catch (e) {
  }
  return true;
}
async function pushLauncherState() {
  try {
    if (!window.GhostNative || !window.GhostNative.updateLauncherState)
      return false;
    let cur = "";
    try {
      const r = await fetch("/api/workspace");
      const d = await r.json();
      cur = d.workspace || "";
    } catch (e) {
    }
    window.GhostNative.updateLauncherState(JSON.stringify({
      recents: wsRecents.slice(0, 6),
      current: cur
    }));
    return true;
  } catch (e) {
    return false;
  }
}
var shortcutHandled = false;
async function applyShortcutTarget(t) {
  if (!t) return "none";
  if (t.kind === "newfile") {
    const b = $("newFileBtn");
    if (b) b.click();
    return "newfile";
  }
  if (t.kind !== "workspace") return "none";
  let cur = "";
  try {
    const r = await fetch("/api/workspace");
    const d = await r.json();
    cur = d.workspace || "";
  } catch (e) {
  }
  if (cur && cur === t.path) {
    addMsg("SYSTEM", "\u{1F4C2} Already in " + shortcutBaseName(t.path) + " - opened from the home screen.");
    return "already";
  }
  const ok = await switchWorkspace(t.path, true);
  if (ok) {
    addMsg("SYSTEM", "\u{1F4C2} Opened " + shortcutBaseName(t.path) + " from the home-screen shortcut.");
    return "opened";
  }
  shortcutDropRecent(t.path);
  pushLauncherState();
  addMsg("SYSTEM", "\u{1F4C2} " + shortcutBaseName(t.path) + " is not available on this device anymore, so the shortcut opened your usual home instead. It has been taken off the shortcut list.");
  return "stale";
}
function shortcutPollOnce() {
  try {
    if (shortcutHandled) return true;
    if (!window.__ghostBooted || !window.__ghostRestoreDone) return false;
    if (!window.GhostNative || !window.GhostNative.takeShortcutTarget) {
      shortcutHandled = true;
      return true;
    }
    const raw = window.GhostNative.takeShortcutTarget();
    if (!raw) return false;
    shortcutHandled = true;
    const t = shortcutParseTarget(raw);
    if (t) applyShortcutTarget(t);
    return true;
  } catch (e) {
    return false;
  }
}
function shortcutPollChain(left) {
  if (shortcutHandled) return;
  if (shortcutPollOnce()) return;
  if (left > 0)
    setTimeout(() => shortcutPollChain(left - 1), 600);
}
setTimeout(() => shortcutPollChain(40), 800);
setTimeout(() => {
  pushLauncherState();
}, 2500);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    shortcutHandled = false;
    shortcutPollChain(6);
  }
});
window.__ghostShortcuts = {
  shortcutBaseName,
  shortcutParseTarget,
  shortcutDropRecent,
  pushLauncherState,
  applyShortcutTarget,
  shortcutPollOnce,
  getRecents: () => wsRecents.slice()
};
$("findBtn").onclick = () => $("findPanel").classList.toggle("hidden");
$("findClose").onclick = () => $("findPanel").classList.add("hidden");
try {
  const ft = JSON.parse(
    localStorage.getItem("ghostide.findText") || "{}"
  );
  if (ft.q) $("findQuery").value = ft.q;
  if (ft.rep) $("findReplacement").value = ft.rep;
} catch (e) {
}
for (const fid of ["findQuery", "findReplacement"]) {
  const fel = $(fid);
  if (fel) fel.addEventListener("input", () => {
    try {
      localStorage.setItem("ghostide.findText", JSON.stringify({
        q: $("findQuery").value,
        rep: $("findReplacement").value
      }));
    } catch (e) {
    }
  });
}
function jumpToLine(n) {
  try {
    const line = view.state.doc.line(n);
    view.dispatch({
      selection: { anchor: line.from },
      scrollIntoView: true
    });
    view.focus();
  } catch (e) {
  }
}
var findMatches = [];
var findIdx = -1;
function findOpts() {
  return {
    ignoreCase: !!($("findIgnoreCase") && $("findIgnoreCase").checked),
    regex: !!($("findRegex") && $("findRegex").checked)
  };
}
try {
  const saved = JSON.parse(
    localStorage.getItem("ghostide.findOpts") || "{}"
  );
  if ($("findIgnoreCase"))
    $("findIgnoreCase").checked = !!saved.ignoreCase;
  if ($("findRegex")) $("findRegex").checked = !!saved.regex;
} catch (e) {
}
for (const id of ["findIgnoreCase", "findRegex"]) {
  const el = $(id);
  if (el) el.addEventListener("change", () => {
    try {
      localStorage.setItem(
        "ghostide.findOpts",
        JSON.stringify(findOpts())
      );
    } catch (e) {
    }
  });
}
async function findJump(dir) {
  if (!findMatches.length) return;
  findIdx = (findIdx + dir + findMatches.length) % findMatches.length;
  const m = findMatches[findIdx];
  await openFile(m.path);
  jumpToLine(m.line);
}
$("findPrev").onclick = () => findJump(-1);
$("findNext").onclick = () => findJump(1);
$("findGo").onclick = async () => {
  const q = $("findQuery").value;
  const box = $("findResults");
  if (!q) return;
  box.textContent = "searching\u2026";
  const d = await postJson(
    "/api/search",
    Object.assign({ query: q }, findOpts())
  );
  if (d.error) {
    box.textContent = d.error;
    return;
  }
  findMatches = d.matches || [];
  findIdx = -1;
  box.innerHTML = "";
  if (!d.matches.length) {
    box.textContent = "No matches.";
    return;
  }
  const byFile = /* @__PURE__ */ new Map();
  for (const m of d.matches) {
    if (!byFile.has(m.path)) byFile.set(m.path, []);
    byFile.get(m.path).push(m);
  }
  for (const [path, ms] of byFile) {
    const head = document.createElement("div");
    head.className = "findRow";
    head.textContent = "\u{1F4C4} " + path + " (" + ms.length + ")";
    head.onclick = () => openFile(path);
    box.appendChild(head);
    for (const m of ms) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.style.paddingLeft = "22px";
      row.textContent = m.line + "  " + m.text;
      row.onclick = async () => {
        await openFile(m.path);
        jumpToLine(m.line);
      };
      box.appendChild(row);
    }
  }
  if (d.truncated) {
    const n = document.createElement("div");
    n.className = "dim";
    n.textContent = "(stopped at 200 matches)";
    box.appendChild(n);
  }
};
$("findSemantic").onclick = async () => {
  const q = $("findQuery").value;
  const box = $("findResults");
  if (!q.trim()) return;
  box.textContent = "reading the code by meaning\u2026";
  const d = await postJson("/api/semsearch", { query: q });
  if (d.error) {
    box.textContent = d.error;
    return;
  }
  box.innerHTML = "";
  if (!d.results.length) {
    box.textContent = "No functions matched that meaning.";
    return;
  }
  for (const r of d.results) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = "\u{1F9E0} " + r.name + "  " + r.path + ":" + r.line + "  (why: " + r.matched.join(", ") + ")";
    row.title = r.snippet;
    row.onclick = async () => {
      await openFile(r.path);
      jumpToLine(r.line);
    };
    box.appendChild(row);
  }
  const n = document.createElement("div");
  n.className = "dim";
  n.textContent = "Meaning ranking: identifier words + body terms + related coding concepts. Not a neural embedding.";
  box.appendChild(n);
};
$("findIndexed").onclick = async () => {
  const q = $("findQuery").value;
  const box = $("findResults");
  if (!q.trim()) return;
  box.textContent = "indexing + searching\u2026";
  const d = await postJson("/api/eco/search", { query: q });
  if (d.error) {
    box.textContent = d.error;
    return;
  }
  box.innerHTML = "";
  if (!d.hits || !d.hits.length) {
    box.textContent = "No matches in the index.";
    return;
  }
  for (const h of d.hits) {
    const wins = h.windows || [];
    const firstLine = wins.length && wins[0].match_lines && wins[0].match_lines.length ? wins[0].match_lines[0] : 1;
    const head = document.createElement("div");
    head.className = "findRow";
    head.textContent = "\u{1F50E} " + h.rel + "  (~" + (h.excerpt_tokens_est || 0) + " tok excerpt)";
    head.onclick = async () => {
      await openFile(h.rel);
      jumpToLine(firstLine);
    };
    box.appendChild(head);
    for (const w of wins) {
      const pre = document.createElement("pre");
      pre.className = "findExcerpt";
      const wLines = (w.text || "").split("\n");
      pre.textContent = wLines.map((t, i) => w.start_line + i + "  " + t).join("\n");
      const target = w.match_lines && w.match_lines.length ? w.match_lines[0] : w.start_line;
      pre.onclick = async () => {
        await openFile(h.rel);
        jumpToLine(target);
      };
      box.appendChild(pre);
    }
  }
  const n = document.createElement("div");
  n.className = "dim";
  n.textContent = "GhostIndex FTS5: " + d.shown + " of " + d.total_matches + " file(s) shown, excerpts token-budgeted" + (d.capped ? " (capped by " + (d.capped_by || []).join(", ") + ")" : "") + ". Counts are the tool's estimates.";
  box.appendChild(n);
};
var embedPollTimer = null;
function embedPollStop() {
  if (embedPollTimer) {
    clearInterval(embedPollTimer);
    embedPollTimer = null;
  }
}
function embedPollStart() {
  if (!embedPollTimer)
    embedPollTimer = setInterval(refreshFindNeural, 2e3);
}
async function refreshFindNeural() {
  const q = $("findQuery").value;
  const box = $("findResults");
  let st;
  try {
    const r = await fetch("/api/embed/status");
    st = await r.json();
  } catch (e) {
    embedPollStop();
    box.textContent = "Neural search is unavailable: " + e;
    return;
  }
  const dl = st.model.download || {};
  if (!st.model.present) {
    box.textContent = "";
    const n2 = document.createElement("div");
    if (dl.state === "downloading") {
      embedPollStart();
      n2.textContent = "Downloading the embedding model\u2026 " + Math.round(100 * (dl.done || 0) / (dl.total || 1)) + "% of about 139 MB. Neural search starts when it lands.";
      box.appendChild(n2);
      return;
    }
    if (dl.state === "verifying") {
      embedPollStart();
      n2.textContent = "Verifying the embedding model checksum\u2026";
      box.appendChild(n2);
      return;
    }
    embedPollStop();
    n2.textContent = "Neural search needs the embedding model (nomic-embed-text-v1.5, about 139 MB). It runs fully on this machine; nothing is sent anywhere." + (dl.state === "error" ? " Last download error: " + dl.error : "");
    box.appendChild(n2);
    const b2 = document.createElement("button");
    b2.textContent = "Download embedding model";
    b2.onclick = async () => {
      const d2 = await postJson("/api/embed/download", {});
      if (d2.error) {
        box.textContent = d2.error;
        return;
      }
      refreshFindNeural();
    };
    box.appendChild(b2);
    return;
  }
  if (st.build.state === "building") {
    embedPollStart();
    box.textContent = "Building the neural index\u2026 " + (st.build.done || 0) + " of " + (st.build.total || 0) + " changed file(s) embedded.";
    return;
  }
  embedPollStop();
  if (st.build.state === "error") {
    box.textContent = "The last index build failed: " + st.build.error;
    return;
  }
  if (!st.index.chunks) {
    box.textContent = "";
    const n2 = document.createElement("div");
    n2.textContent = "The embedding model is ready, but this workspace has no neural index yet. Building it embeds every code chunk locally; only changed files are re-embedded on later builds.";
    box.appendChild(n2);
    const b2 = document.createElement("button");
    b2.textContent = "Build index";
    b2.onclick = async () => {
      const d2 = await postJson("/api/embed/build", {});
      if (d2.error) {
        box.textContent = d2.error;
        return;
      }
      refreshFindNeural();
    };
    box.appendChild(b2);
    return;
  }
  if (!q.trim()) {
    box.textContent = "Type a plain-English description of the code, then tap Neural.";
    return;
  }
  box.textContent = "asking the embedding model\u2026";
  const d = await postJson(
    "/api/embed/search",
    { query: q }
  );
  if (d.error) {
    box.textContent = d.error;
    return;
  }
  if (!d.available) {
    box.textContent = "Neural search is not ready: " + (d.notice || "unknown reason");
    return;
  }
  box.textContent = "";
  if (!d.results.length) {
    box.textContent = "No chunks matched that meaning.";
    return;
  }
  for (const r of d.results) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = "\u2726 " + r.path + ":" + r.start_line + "  (" + Math.round(r.score * 100) + "%)" + (r.name ? "  " + r.name : "") + "  " + r.excerpt;
    row.onclick = async () => {
      await openFile(r.path);
      jumpToLine(r.start_line);
    };
    box.appendChild(row);
  }
  const n = document.createElement("div");
  n.className = "dim";
  n.textContent = "Neural embeddings (local model): " + st.index.chunks + " chunks over " + st.index.files + " files; scores are cosine similarity.";
  box.appendChild(n);
  const b = document.createElement("button");
  b.textContent = "Refresh index";
  b.onclick = async () => {
    const d2 = await postJson("/api/embed/build", {});
    if (d2.error) {
      box.textContent = d2.error;
      return;
    }
    refreshFindNeural();
  };
  box.appendChild(b);
}
$("findNeural").onclick = refreshFindNeural;
$("findReplace").onclick = async () => {
  const q = $("findQuery").value;
  if (!q) return;
  const dry = await postJson("/api/replace", {
    query: q,
    replacement: $("findReplacement").value,
    dryRun: true
  });
  if (dry.error) {
    alert(dry.error);
    return;
  }
  if (!dry.replacements) {
    $("findResults").textContent = 'No occurrences of "' + q + '" to replace.';
    return;
  }
  if (!confirm("Replace " + dry.replacements + ' occurrence(s) of "' + q + '" in ' + dry.filesChanged + " file(s)? Open tabs keep their in-editor copy until reopened."))
    return;
  const d = await postJson("/api/replace", {
    query: q,
    replacement: $("findReplacement").value
  });
  if (d.error) {
    alert(d.error);
    return;
  }
  macroCapture({
    kind: "replace",
    find: q,
    replace: $("findReplacement").value,
    regex: false
  });
  $("findResults").textContent = "Replaced " + d.replacements + " occurrence(s) in " + d.filesChanged + " file(s).";
  loadFiles();
};
var splitView = null;
var splitFile = null;
var splitDirty = false;
function splitExtensions(path, large) {
  if (large === void 0) {
    const st = path ? tabStates.get(path) : null;
    large = !!(st && isLargeFileSize(st.doc.length));
  }
  return [
    basicSetup,
    oneDark,
    ghostTheme,
    syntaxHighlighting(ghostHighlight),
    wrapComp.of(large ? [] : wrapExt()),
    indentComp.of(indentExt()),
    wsComp.of(large ? [] : wsExt()),
    /* Cycle 8 I9: the split pane gets the same
       compartments - it has its own extension list
       and would otherwise silently miss the cycle. */
    diagComp.of(large ? [] : diagExt()),
    foldComp.of(large ? codeFolding() : foldExt()),
    /* v3.30.0 UX pass: same scroll margins as the main
       pane (see baseExtensions). */
    EditorView.scrollMargins.of(() => uxScrollMarginsFor(window.innerWidth)),
    /* v3.43.0: the split pane never had indentWithTab -
       Tab walked focus out of the split editor instead
       of indenting. Same binding as the main pane. */
    keymap.of([indentWithTab]),
    keymap.of(foldKeymap),
    /* v3.34.0: via langComp, like the main pane, so a
       lazy pack finishing its load can reconfigure the
       split state in place (see LAZYLANG). */
    langComp.of(langFor(path || "") || []),
    keymap.of([
      { key: "Mod-s", run: () => {
        saveSplit();
        return true;
      } }
    ]),
    EditorView.updateListener.of((u) => {
      if (u.docChanged && splitFile) {
        splitDirty = true;
        tabDirty.set(splitFile, true);
        $("splitName").textContent = "\u25CF " + splitFile;
      }
    })
  ];
}
function syncSplitBack() {
  if (!splitView || !splitFile) return;
  tabStates.set(splitFile, EditorState.create({
    doc: splitView.state.doc.toString(),
    extensions: baseExtensions(
      splitFile,
      isLargeFileSize(splitView.state.doc.length)
    )
  }));
  tabDirty.set(splitFile, splitDirty);
}
async function openSplit(path) {
  if (!path) return;
  if (path === currentFile) {
    alert("That file is already in the main pane.");
    return;
  }
  if (splitFile === path) {
    if (splitView) splitView.focus();
    return;
  }
  syncSplitBack();
  const sst = await megaStat(path);
  if (sst && isMegaFileSize(sst.total)) {
    openMegaViewer(path, sst.total);
    return;
  }
  await ensureLazyLang(path);
  let docText;
  if (tabStates.has(path)) {
    docText = tabStates.get(path).doc.toString();
  } else {
    const r = await fetch("/api/file?path=" + encodeURIComponent(path));
    const d = await r.json();
    if (d.error) {
      alert(d.error);
      return;
    }
    if (d.content && isLargeFileSize(d.content.length) && !confirm(path + " is " + Math.round(d.content.length / 1024) + " KB - it will open in Large File Mode: syntax checks, LSP and autocomplete are off for this file. Open it anyway?")) return;
    docText = d.content;
    tabOrder.push(path);
    tabStates.set(path, EditorState.create({
      doc: docText,
      extensions: baseExtensions(path, isLargeFileSize(docText.length))
    }));
    tabDirty.set(path, false);
    renderTabs();
  }
  splitFile = path;
  splitDirty = !!tabDirty.get(path);
  const st = EditorState.create({
    doc: docText,
    extensions: splitExtensions(path, isLargeFileSize(docText.length))
  });
  if (!splitView) {
    splitView = new EditorView({ state: st, parent: $("editor2") });
    attachEditorCtxMenu(splitView);
  } else {
    splitView.setState(st);
  }
  $("splitName").textContent = (splitDirty ? "\u25CF " : "") + path;
  $("splitCol").classList.remove("hidden");
  splitView.focus();
  noteRecentFile(path);
}
function closeSplit() {
  syncSplitBack();
  splitFile = null;
  splitDirty = false;
  $("splitCol").classList.add("hidden");
  if (splitView) {
    splitView.setState(EditorState.create({
      doc: "",
      extensions: splitExtensions(null)
    }));
  }
  renderTabs();
}
async function saveSplit() {
  if (!splitFile || !splitView) return;
  const d = await postJson("/api/file", {
    path: splitFile,
    content: splitView.state.doc.toString()
  });
  if (d.error) {
    alert(d.error);
    return;
  }
  splitDirty = false;
  tabDirty.set(splitFile, false);
  $("splitName").textContent = splitFile;
  try {
    localStorage.removeItem(draftKey(splitFile));
  } catch (e) {
  }
  syncSplitBack();
  renderTabs();
}
$("splitBtn").onclick = () => {
  if (splitFile) {
    closeSplit();
    return;
  }
  openQuick("split");
};
$("splitClose").onclick = () => closeSplit();
$("splitSave").onclick = () => saveSplit();
var quickMode = "open";
var quickFiles = [];
var quickSymbols = [];
async function openQuick(mode) {
  quickMode = mode || "open";
  if (quickMode === "command") {
    $("quickInput").placeholder = "Type a command\u2026 (Enter runs, Esc closes)";
    $("quickInput").value = "";
    renderQuick("");
    $("quickPanel").classList.remove("hidden");
    $("quickInput").focus();
    return;
  }
  $("quickInput").placeholder = "Open file by name\u2026 (Enter opens, Esc closes)";
  if (quickMode === "mention")
    $("quickInput").placeholder = "Mention a file\u2026 (tap to insert @file)";
  try {
    const r = await fetch("/api/files");
    const d = await r.json();
    quickFiles = (d.files || []).filter((f) => f.type === "file").map((f) => f.path);
  } catch (e) {
    quickFiles = [];
  }
  $("quickInput").value = "";
  renderQuick("");
  $("quickPanel").classList.remove("hidden");
  $("quickInput").focus();
}
function closeQuick() {
  $("quickPanel").classList.add("hidden");
}
function noteRecentFile(p) {
  try {
    let arr = JSON.parse(
      localStorage.getItem("ghostide-recent-files") || "[]"
    );
    arr = [p, ...arr.filter((x) => x !== p)].slice(0, 8);
    localStorage.setItem("ghostide-recent-files", JSON.stringify(arr));
  } catch (e) {
  }
}
function renderQuick(q) {
  const list = $("quickList");
  list.innerHTML = "";
  const needle = q.toLowerCase();
  if (quickMode === "command") {
    const matches2 = COMMANDS.concat(pluginCommands).filter((c) => c.title.toLowerCase().includes(needle)).slice(0, 30);
    for (const c of matches2) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = "\u2318 " + c.title;
      row.onclick = () => {
        closeQuick();
        c.run();
      };
      list.appendChild(row);
    }
    if (!matches2.length)
      list.innerHTML = '<div class="dim">No commands match.</div>';
    return;
  }
  if (quickMode === "symbol") {
    const matches2 = quickSymbols.filter((s) => s.name.toLowerCase().includes(needle)).slice(0, 30);
    for (const s of matches2) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = "\u0192 " + s.name + (s.path && s.path !== currentFile ? "  \xB7 " + s.path + ":" + s.line : "  \xB7 line " + s.line);
      row.onclick = async () => {
        closeQuick();
        if (s.path && s.path !== currentFile)
          await openFile(s.path);
        jumpToLine(s.line);
      };
      list.appendChild(row);
    }
    if (!matches2.length)
      list.innerHTML = '<div class="dim">No symbols match.</div>';
    return;
  }
  if (quickMode === "mention") {
    const matches2 = quickFiles.filter((f) => f.toLowerCase().includes(needle)).slice(0, 30);
    for (const f of matches2) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = "@ " + f;
      row.onclick = () => {
        closeQuick();
        const ta = $("chatText");
        ta.value += (ta.value && !ta.value.endsWith(" ") ? " " : "") + "@" + f + " ";
        ta.focus();
      };
      list.appendChild(row);
    }
    if (!matches2.length)
      list.innerHTML = '<div class="dim">No files match.</div>';
    return;
  }
  let recents = [];
  try {
    recents = JSON.parse(
      localStorage.getItem("ghostide-recent-files") || "[]"
    );
  } catch (e) {
    recents = [];
  }
  let ordered = quickFiles.filter((f) => f.toLowerCase().includes(needle));
  if (!needle) {
    const recentSet = recents.filter((p) => ordered.includes(p));
    ordered = [
      ...recentSet,
      ...ordered.filter((f) => !recentSet.includes(f))
    ];
  }
  const matches = ordered.slice(0, 30);
  for (const f of matches) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = (!needle && recents.includes(f) ? "\u{1F558} " : "") + f;
    row.onclick = () => {
      closeQuick();
      if (quickMode === "split") openSplit(f);
      else openFile(f);
    };
    list.appendChild(row);
  }
  if (!matches.length)
    list.innerHTML = '<div class="dim">No files match.</div>';
}
$("quickInput").addEventListener(
  "input",
  (e) => renderQuick(e.target.value)
);
$("quickInput").addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeQuick();
  if (e.key === "Enter") {
    const first = $("quickList").querySelector(".findRow");
    if (first) first.click();
  }
});
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    if ($("quickPanel").classList.contains("hidden")) openQuick("open");
    else closeQuick();
  }
});
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "p") {
    e.preventDefault();
    if ($("quickPanel").classList.contains("hidden"))
      openQuick("command");
    else closeQuick();
  }
});
$("toolQuick").onclick = () => {
  hideTools();
  openQuick("open");
};
function extractSymbols(text) {
  const res = [
    /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/,
    /^\s*class\s+([A-Za-z_]\w*)/,
    /^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_]\w*)/,
    /^\s*(?:const|let|var)\s+([A-Za-z_]\w*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_]\w*)\s*=>/
  ];
  const syms = [];
  text.split("\n").forEach((ln, i) => {
    for (const re of res) {
      const m = ln.match(re);
      if (m) {
        syms.push({ name: m[1], line: i + 1 });
        break;
      }
    }
  });
  return syms;
}
$("toolOutline").onclick = () => {
  hideTools();
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  const syms = extractSymbols(view.state.doc.toString());
  $("todoTitle").textContent = "Outline: " + currentFile;
  const box = $("todoResults");
  box.innerHTML = "";
  if (!syms.length)
    box.textContent = "No functions or classes found in this file.";
  for (const s of syms) {
    const row = document.createElement("div");
    row.className = "todoRow";
    row.textContent = s.name + "  \xB7  line " + s.line;
    row.onclick = () => jumpToLine(s.line);
    box.appendChild(row);
  }
  $("todoPanel").classList.remove("hidden");
};
$("toolGoto").onclick = () => {
  hideTools();
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  const n = parseInt(prompt("Go to line:"), 10);
  if (n >= 1) jumpToLine(n);
};
$("menuCopyPath").onclick = async () => {
  $("fileMenu").classList.add("hidden");
  if (!menuTarget) return;
  try {
    await navigator.clipboard.writeText(menuTarget.path);
  } catch (e) {
    prompt("Copy the path:", menuTarget.path);
  }
};
$("menuDownload").onclick = async () => {
  $("fileMenu").classList.add("hidden");
  if (!menuTarget) return;
  const r = await fetch("/api/file?path=" + encodeURIComponent(menuTarget.path));
  const d = await r.json();
  if (d.error) {
    alert(d.error);
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([d.content], { type: "text/plain" })
  );
  a.download = menuTarget.path.split("/").pop();
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
};
$("menuSplit").onclick = () => {
  $("fileMenu").classList.add("hidden");
  if (menuTarget) openSplit(menuTarget.path);
};
$("menuDuplicate").onclick = async () => {
  $("fileMenu").classList.add("hidden");
  if (!menuTarget || menuTarget.type === "dir") return;
  const name = prompt(
    "Duplicate as:",
    copyName(menuTarget.path)
  );
  if (!name || name === menuTarget.path) return;
  const r = await fetch("/api/file?path=" + encodeURIComponent(menuTarget.path));
  const d = await r.json();
  if (d.error) {
    alert(d.error);
    return;
  }
  const w = await fetch("/api/file", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: name,
      content: d.content || ""
    })
  });
  const wd = await w.json();
  if (wd.error) {
    alert(wd.error);
    return;
  }
  loadFiles();
};
$("ckptBtn").onclick = () => openCheckpointsPanel();
var agentNotesBtn = $("agentNotesBtn");
if (agentNotesBtn)
  agentNotesBtn.onclick = async () => {
    const box = studioPanel("Agent notes");
    let content = "";
    try {
      const r = await fetch("/api/file?path=" + encodeURIComponent(".ghostide/agent-notes.md"));
      const d = await r.json();
      if (!d.error) content = d.content || "";
    } catch (e) {
    }
    box.textContent = "";
    const pre = document.createElement("pre");
    pre.textContent = content.trim() ? content : "(no agent notes yet - the agent writes them with its NOTE action)";
    box.appendChild(pre);
    if (content.trim()) {
      const clr = document.createElement("button");
      clr.className = "ghostbtn";
      clr.textContent = "Clear notes";
      clr.onclick = async () => {
        await postJson(
          "/api/file",
          { path: ".ghostide/agent-notes.md", content: "" }
        );
        pre.textContent = "(notes cleared)";
        clr.remove();
      };
      box.appendChild(clr);
    }
  };
$("agentResumeBtn").onclick = () => {
  const active = agentActiveLoad();
  if (!active || !active.task) {
    addMsg("SYSTEM", "No saved agent task to resume.");
    return;
  }
  addMsg("SYSTEM", "Resuming the saved agent task: " + active.task);
  runAgent(active.task, {
    plan: active.plan || "",
    todos: active.todos || [],
    staged: active.staged || {},
    deletions: active.deletions || []
  });
};
$("clearChatBtn").onclick = () => {
  if (!confirm("Clear this project's chat history?")) return;
  history2.length = 0;
  primerContext = null;
  recallContext = null;
  recallTaskLabel = "";
  saveHistory();
  $("chatLog").innerHTML = "";
  addMsg("GHOST", GREETING);
};
function primerChatState(resp) {
  if (!resp || resp.error || !resp.primer) return null;
  const chk = resp.check || {};
  return {
    history: [],
    primerContext: resp.primer,
    passed: chk.ok === true,
    filesChecked: chk.files_checked || 0,
    errors: chk.errors || []
  };
}
function handoffText(resp) {
  if (!resp || resp.error || !resp.handoff) return null;
  return resp.handoff;
}
$("primeBtn").onclick = async () => {
  const btn = $("primeBtn");
  btn.disabled = true;
  addMsg("SYSTEM", "\u{1F9ED} Building a starter bundle for this project with GhostPrimer\u2026");
  try {
    const d = await postJson("/api/eco/prime", {});
    const st = primerChatState(d);
    if (!st) {
      addMsg("SYSTEM", "Primer failed: " + (d.error || "the tool could not run."));
      return;
    }
    history2.length = 0;
    primerContext = st.primerContext;
    saveHistory();
    $("chatLog").innerHTML = "";
    addMsg("SYSTEM", "\u{1F9ED} New chat, primed with this project. GhostPrimer check " + (st.passed ? "passed" : "FAILED") + " (" + st.filesChecked + " bundle file(s) verified). The bundle below is this chat's first context; it is saved in the project at .ghostide/primer/.");
    renderRich(addMsg("GHOST", ""), st.primerContext);
  } catch (e) {
    addMsg("SYSTEM", "Primer failed to reach the server.");
  } finally {
    btn.disabled = false;
  }
};
$("handoffBtn").onclick = async () => {
  const btn = $("handoffBtn");
  btn.disabled = true;
  addMsg("SYSTEM", "\u{1F4E6} Drafting a handoff pack from repo facts with GhostHandoff (propose-only: nothing is committed, sent, or changed)\u2026");
  try {
    const d = await postJson("/api/eco/handoff", {});
    const md = handoffText(d);
    if (!md) {
      addMsg("SYSTEM", "Handoff failed: " + (d.error || "the tool could not build a pack."));
      return;
    }
    addMsg("SYSTEM", "\u{1F4E6} Handoff draft saved in the project at .ghostide/handoff/HANDOFF.md - a draft for you to read; nothing was sent anywhere.");
    renderRich(addMsg("GHOST", ""), md);
  } catch (e) {
    addMsg("SYSTEM", "Handoff failed to reach the server.");
  } finally {
    btn.disabled = false;
  }
};
function atlasState(resp) {
  if (!resp || resp.error || !Array.isArray(resp.files))
    return null;
  let totalTokens = 0;
  for (const f of resp.files) totalTokens += f.tokens || 0;
  return {
    title: resp.title || "",
    files: resp.files,
    totalTokens,
    packages: Array.isArray(resp.packages) ? resp.packages : [],
    dead: Array.isArray(resp.dead_candidates) ? resp.dead_candidates : [],
    git: resp.git || null
  };
}
function recallRows(resp) {
  if (!resp || resp.error) return null;
  if (resp.mode === "recall") {
    const rows = (resp.selected || []).map((e) => {
      const p = e.provenance || {};
      return {
        id: e.id,
        title: e.title,
        tokens: e.tokens_estimate || 0,
        score: typeof e.score === "number" ? e.score : null,
        pinned: !!e.pinned,
        path: p.path || "",
        line: p.line || null,
        date: p.date || null,
        commit: p.commit || null,
        sourceType: "",
        status: "",
        blocked: false
      };
    });
    return {
      mode: "recall",
      task: resp.task || "",
      rows,
      notSelected: resp.not_selected || [],
      conflicts: resp.conflicts || []
    };
  }
  if (resp.mode === "scan") {
    const rows = (resp.items || []).map((e) => ({
      id: e.id,
      title: e.title,
      tokens: e.tokens_estimate || 0,
      score: null,
      pinned: false,
      path: e.path || "",
      line: e.line || null,
      date: e.date || null,
      commit: null,
      sourceType: e.source_type || "",
      status: e.status || "",
      blocked: !!e.blocked
    }));
    return {
      mode: "scan",
      task: "",
      rows,
      notSelected: [],
      conflicts: []
    };
  }
  return null;
}
function recallContextState(resp) {
  if (!resp || resp.error || !resp.context) return null;
  return { context: resp.context, totals: resp.totals || null };
}
async function addRecallToContext(task) {
  try {
    const d = await postJson("/api/eco/recall", {
      task: task || "",
      budget: sliceBudget(),
      context: true
    });
    const st = recallContextState(d);
    if (!st) {
      addMsg("SYSTEM", "Recall could not build its bundle: " + (d.error || "the tool could not run."));
      return;
    }
    recallContext = st.context;
    recallTaskLabel = task || "";
    const t = st.totals || {};
    $("ctxMeter").textContent = "context: recall memory \xB7 " + (t.memory_items != null ? t.memory_items + " items \xB7 " : "") + "~" + (t.prompt_tokens_estimate != null ? t.prompt_tokens_estimate : "?") + " est tok (GhostRecall estimates)";
    addMsg("SYSTEM", "\u{1F4DA} Recalled memory is attached to this chat's context" + (task ? " for: " + task : "") + ". The bundle is saved in the project at .ghostide/recall/; clear the chat to drop it.");
  } catch (e) {
    addMsg("SYSTEM", "Recall failed to reach the server.");
  }
}
function renderRecallResults(st) {
  const body = addMsg("GHOST", "");
  const head = document.createElement("div");
  head.textContent = st.mode === "recall" ? "\u{1F4DA} GhostRecall ranked this project's memory for: " + st.task : "\u{1F4DA} GhostRecall found this project's memory:";
  body.appendChild(head);
  if (!st.rows.length) {
    const none2 = document.createElement("div");
    none2.className = "dim";
    none2.textContent = "No memory items were selected. Recall reads DECISIONS.md, notes, docs, changelogs and git history inside the project.";
    body.appendChild(none2);
  }
  for (const r of st.rows) {
    const row = document.createElement("div");
    row.className = "findRow";
    const main = document.createElement("span");
    main.textContent = (r.pinned ? "\u{1F4CC} " : "") + r.title;
    row.appendChild(main);
    const meta = document.createElement("span");
    meta.className = "dim";
    let prov = r.commit ? "git " + String(r.commit).slice(0, 10) : r.path + (r.line ? ":" + r.line : "");
    meta.textContent = " \xB7 ~" + r.tokens + " est tok \xB7 " + prov + (r.date ? " \xB7 " + r.date : "") + (r.score != null ? " \xB7 score " + r.score.toFixed(3) : "") + (r.sourceType ? " \xB7 " + r.sourceType : "") + (r.status && r.status !== "active" ? " \xB7 " + r.status : "") + (r.blocked ? " \xB7 blocked (secret findings)" : "");
    row.appendChild(meta);
    if (r.path && !r.commit) {
      row.onclick = () => {
        openFile(r.path).then(() => {
          if (r.line) jumpToLine(r.line);
        }).catch(() => {
        });
      };
    }
    body.appendChild(row);
  }
  for (const c of st.conflicts) {
    const row = document.createElement("div");
    row.className = "dim";
    row.textContent = "\u26A0 conflict (" + (c.type || "") + "): " + (c.note || "");
    body.appendChild(row);
  }
  if (st.notSelected.length) {
    const ns = document.createElement("div");
    ns.className = "dim";
    const reasons = [...new Set(
      st.notSelected.map((e) => e.reason)
    )].join(", ");
    ns.textContent = "Not selected: " + st.notSelected.length + " item(s) (" + reasons + ").";
    body.appendChild(ns);
  }
  if (st.rows.length) {
    const add = document.createElement("button");
    add.className = "ghostbtn";
    add.textContent = "\u2795 Add the selected memory to chat context";
    add.onclick = async () => {
      add.disabled = true;
      add.textContent = "Adding\u2026";
      await addRecallToContext(st.task);
      add.textContent = "\u2713 Added - it rides with your next messages";
    };
    body.appendChild(add);
  }
  const note = document.createElement("div");
  note.className = "dim";
  note.textContent = "Token counts are GhostRecall estimates, not exact tokenizer counts.";
  body.appendChild(note);
}
$("recallBtn").onclick = async () => {
  const btn = $("recallBtn");
  btn.disabled = true;
  const task = $("chatText").value.trim();
  addMsg("SYSTEM", task ? "\u{1F4DA} Recalling project memory for: " + task + "\u2026" : "\u{1F4DA} Listing this project's memory with GhostRecall\u2026");
  try {
    const d = await postJson("/api/eco/recall", { task });
    const st = recallRows(d);
    if (!st) {
      addMsg("SYSTEM", "Recall failed: " + (d.error || "the tool could not run."));
      return;
    }
    renderRecallResults(st);
  } catch (e) {
    addMsg("SYSTEM", "Recall failed to reach the server.");
  } finally {
    btn.disabled = false;
  }
};
function parseLosses(lossesMd) {
  const out = [];
  if (!lossesMd) return out;
  let cur = null;
  for (const ln of String(lossesMd).split("\n")) {
    if (ln.startsWith("## ")) {
      cur = { name: ln.slice(3).trim(), detail: "" };
      out.push(cur);
    } else if (cur && ln.trim()) {
      cur.detail = cur.detail ? cur.detail + " " + ln.trim() : ln.trim();
    }
  }
  return out;
}
function convertState(resp) {
  if (!resp || resp.error || !resp.ok || !Array.isArray(resp.outputs)) return null;
  return {
    target: resp.target || "",
    bundle: resp.bundle || ".ghostide/slice",
    slice: resp.slice || null,
    verify: resp.verify || null,
    outputs: resp.outputs.map((o) => {
      const parsed = parseLosses(o.losses || "");
      return {
        target: o.target || "",
        dir: o.dir || "",
        artifacts: (o.artifacts || []).map((a) => ({
          path: a.path || "",
          content: a.content || ""
        })),
        lossesList: parsed.length ? parsed : (o.losses_names || []).map((n) => ({
          name: n,
          detail: ""
        }))
      };
    })
  };
}
function downloadConverted(name, content) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(
    [content],
    { type: "text/plain" }
  ));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
}
function renderCtxExport(st) {
  const out = $("ctxExportOut");
  out.innerHTML = "";
  const s = st.slice || {};
  const head = document.createElement("div");
  head.textContent = "Exported the current slice (" + (s.mode || "?") + " \xB7 " + (s.files || 0) + " files \xB7 ~" + (s.tokens || 0) + " est tok) from " + st.bundle + " \xB7 output verified by GhostConvert \u2713";
  out.appendChild(head);
  for (const o of st.outputs) {
    const sec = document.createElement("div");
    const title = document.createElement("div");
    title.textContent = o.target + " \u2192 " + o.dir;
    sec.appendChild(title);
    for (const a of o.artifacts) {
      const row = document.createElement("div");
      row.className = "ctxRow";
      const label = document.createElement("span");
      label.textContent = a.path + " (" + a.content.length + " chars)";
      row.appendChild(label);
      const dl = document.createElement("button");
      dl.textContent = "\u2B07 Save";
      dl.onclick = () => downloadConverted(
        a.path.split("/").pop(),
        a.content
      );
      row.appendChild(dl);
      sec.appendChild(row);
      const det = document.createElement("details");
      const sum = document.createElement("summary");
      sum.textContent = "View " + a.path;
      const pre = document.createElement("pre");
      pre.textContent = a.content;
      det.appendChild(sum);
      det.appendChild(pre);
      sec.appendChild(det);
    }
    const ldiv = document.createElement("div");
    if (o.lossesList.length) {
      const lh = document.createElement("div");
      lh.textContent = "Losses for " + o.target + " (" + o.lossesList.length + ", from LOSSES.md):";
      ldiv.appendChild(lh);
      const ul = document.createElement("ul");
      for (const l of o.lossesList) {
        const li = document.createElement("li");
        li.textContent = l.detail ? l.name + " - " + l.detail : l.name;
        ul.appendChild(li);
      }
      ldiv.appendChild(ul);
    } else {
      ldiv.textContent = "Losses for " + o.target + ": none recorded.";
    }
    sec.appendChild(ldiv);
    out.appendChild(sec);
  }
}
$("ctxExportBtn").onclick = async () => {
  const out = $("ctxExportOut");
  const target = $("ctxExportTarget").value;
  const raw = $("ctxMode").value;
  const mode = raw === "file" || raw === "smart" ? "signatures" : raw;
  out.textContent = "Slicing this project and converting with GhostConvert\u2026";
  try {
    const d = await postJson("/api/eco/convert", {
      target,
      mode,
      budget: sliceBudget()
    });
    const st = convertState(d);
    if (!st) {
      out.textContent = "Export failed: " + (d.error || "the tool could not run.");
      return;
    }
    renderCtxExport(st);
  } catch (e) {
    out.textContent = "Export failed to reach the server.";
  }
};
$("setWrap").checked = settings.wrap;
$("setWrap").onchange = (e) => {
  settings.wrap = e.target.checked;
  saveSettings();
  view.dispatch({ effects: wrapComp.reconfigure(
    isLargeFileSize(view.state.doc.length) ? [] : wrapExt()
  ) });
  if (splitView) splitView.dispatch({ effects: wrapComp.reconfigure(
    isLargeFileSize(splitView.state.doc.length) ? [] : wrapExt()
  ) });
};
$("setDiag").checked = settings.diag !== false;
$("setDiag").onchange = (e) => {
  settings.diag = e.target.checked;
  saveSettings();
  view.dispatch({ effects: diagComp.reconfigure(
    isLargeFileSize(view.state.doc.length) ? [] : diagExt()
  ) });
  if (splitView) splitView.dispatch({ effects: diagComp.reconfigure(
    isLargeFileSize(splitView.state.doc.length) ? [] : diagExt()
  ) });
  if (!settings.diag) {
    diagProblem = null;
    view.dispatch(setDiagnostics(view.state, []));
    const chip = $("diagChip");
    if (chip) chip.classList.add("hidden");
  } else {
    refreshDiagnostics();
  }
};
var diagChipBtn = $("diagChip");
if (diagChipBtn)
  diagChipBtn.onclick = () => {
    if (diagProblem) jumpToLine(diagProblem.line);
  };
$("setLsp").checked = settings.lsp !== false;
$("setLsp").onchange = (e) => {
  settings.lsp = e.target.checked;
  saveSettings();
  if (!settings.lsp) {
    lspDiagsByPath = {};
    applyDiagnostics();
    const chip = $("lspChip");
    if (chip) chip.classList.add("hidden");
  } else {
    if (currentFile)
      lspOpenFile(currentFile, view.state.doc.toString());
    lspRefreshStatus();
  }
};
var lspChipBtn = $("lspChip");
if (lspChipBtn) lspChipBtn.onclick = () => {
  lspChipAction();
};
lspRefreshStatus();
$("setFold").checked = settings.fold !== false;
$("setFold").onchange = (e) => {
  settings.fold = e.target.checked;
  saveSettings();
  view.dispatch({ effects: foldComp.reconfigure(
    isLargeFileSize(view.state.doc.length) ? codeFolding() : foldExt()
  ) });
  if (splitView) splitView.dispatch({ effects: foldComp.reconfigure(
    isLargeFileSize(splitView.state.doc.length) ? codeFolding() : foldExt()
  ) });
};
$("setShort").checked = settings.shortAnswers;
$("setShort").onchange = (e) => {
  settings.shortAnswers = e.target.checked;
  saveSettings();
};
$("setRepoMap").checked = !!settings.repoMap;
$("setRepoMap").onchange = (e) => {
  settings.repoMap = e.target.checked;
  saveSettings();
};
$("setTestOnSave").checked = !!settings.testOnSave;
$("setTestOnSave").onchange = (e) => {
  settings.testOnSave = e.target.checked;
  saveSettings();
};
$("setFont").value = settings.fontSize;
document.documentElement.style.setProperty(
  "--ghost-font",
  settings.fontSize
);
$("setFont").onchange = (e) => {
  settings.fontSize = e.target.value;
  saveSettings();
  document.documentElement.style.setProperty(
    "--ghost-font",
    settings.fontSize
  );
};
var ECO_TOOLRUN = {
  ghostenv: { path: false },
  ghostlogs: { path: true, hint: "log file to slice" },
  ghostdata: { path: true, hint: "data file to slice" },
  ghostschema: { path: true, hint: "schema file to slice" },
  ghostledger: { path: false },
  ghostmcpdoctor: { path: false },
  ghostconsole: { path: false },
  ghostreplay: { path: false },
  ghostexposure: { path: false }
};
async function openMcpPanel() {
  hideTools();
  $("todoTitle").textContent = "MCP servers";
  $("todoResults").textContent = "Loading MCP servers\u2026";
  $("todoPanel").classList.remove("hidden");
  let sd;
  try {
    sd = await (await fetch("/api/mcp/servers")).json();
  } catch (e) {
    $("todoResults").textContent = "Could not reach the server.";
    return;
  }
  const box = $("todoResults");
  box.textContent = "";
  const mcpStatus = {};
  try {
    const st = await (await fetch("/api/mcp/status")).json();
    for (const r of st && st.servers || [])
      mcpStatus[r.name] = r;
  } catch (e) {
  }
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = sd.error ? sd.error : !sd.config ? "No MCP config found. Add a .mcp.json to this workspace (standard mcpServers format) and MCP servers will appear here - and in the agent's briefing." : "Config: " + sd.config + " - " + (sd.servers || []).length + " server(s). Pick one to see its tools.";
  box.appendChild(head);
  for (const s of sd.servers || []) {
    const row = document.createElement("div");
    row.className = "todorow";
    const label = document.createElement("span");
    label.textContent = s.name + " - " + s.transport + " - " + s.target + " [" + (s.transport === "http" ? "Remote server" : "Runs commands on this computer") + "]";
    row.appendChild(label);
    const stRow = mcpStatus[s.name];
    if (stRow) {
      const stSpan = document.createElement("span");
      stSpan.className = "dim";
      stSpan.textContent = "Status: " + stRow.status + (stRow.tools != null ? ", " + stRow.tools + " tool(s)" : "") + (stRow.error ? " - " + stRow.error : "");
      row.appendChild(stSpan);
      const tgl = document.createElement("button");
      tgl.className = "ghostbtn";
      tgl.textContent = stRow.status === "disabled" ? "Enable server" : "Disable server";
      tgl.onclick = async () => {
        tgl.disabled = true;
        try {
          await postJson(
            "/api/mcp/policy",
            {
              server: s.name,
              server_enabled: stRow.status === "disabled"
            }
          );
          _mcpPolicyAt = 0;
        } catch (e) {
        }
        openMcpPanel();
      };
      row.appendChild(tgl);
      if (stRow.status === "needs-auth") {
        const cn = document.createElement("button");
        cn.className = "ghostbtn";
        cn.textContent = "Connect (OAuth)";
        cn.onclick = async () => {
          cn.disabled = true;
          cn.textContent = "Opening sign-in\u2026";
          try {
            const d = await postJson(
              "/api/mcp/oauth/start",
              { server: s.name }
            );
            if (d.error) {
              cn.textContent = d.error;
              return;
            }
            window.open(d.auth_url, "_blank");
            cn.textContent = "Finish in the browser, then reopen this panel";
          } catch (e) {
            cn.textContent = "Connect failed";
          }
        };
        row.appendChild(cn);
      }
    }
    const b = document.createElement("button");
    b.className = "ghostbtn";
    b.textContent = "Tools";
    b.onclick = async () => {
      b.disabled = true;
      b.textContent = "Calling\u2026";
      try {
        const td = await postJson(
          "/api/mcp/tools",
          { server: s.name }
        );
        if (td.error) {
          box.textContent = td.error;
          return;
        }
        box.textContent = "";
        const th = document.createElement("div");
        th.className = "dim";
        th.textContent = s.name + ": " + (td.tools || []).length + " tool(s).";
        box.appendChild(th);
        const rfRow = document.createElement("div");
        rfRow.className = "todorow";
        const rf = document.createElement("button");
        rf.className = "ghostbtn";
        rf.textContent = "\u21BB Refresh tools";
        rf.onclick = async () => {
          rf.disabled = true;
          rf.textContent = "Refreshing\u2026";
          try {
            const nd = await postJson(
              "/api/mcp/tools",
              { server: s.name, refresh: true }
            );
            if (!nd.error) {
              th.textContent = s.name + ": " + (nd.tools || []).length + " tool(s) (refreshed).";
              rf.textContent = "\u2713 Refreshed";
            } else {
              rf.textContent = nd.error;
            }
          } catch (e) {
            rf.textContent = "Refresh failed";
          }
        };
        rfRow.appendChild(rf);
        box.appendChild(rfRow);
        for (const t of td.tools || []) {
          const tr = document.createElement("div");
          tr.className = "todorow";
          const tl = document.createElement("span");
          tl.textContent = t.name + (t.description ? " - " + String(t.description).slice(0, 120) : "");
          tr.appendChild(tl);
          const ann = t.annotations || {};
          const hints = [];
          if (ann.readOnlyHint) hints.push("read-only");
          if (ann.destructiveHint)
            hints.push("destructive");
          if (ann.openWorldHint) hints.push("open-world");
          if (hints.length) {
            const hs = document.createElement("span");
            hs.className = "dim";
            hs.textContent = "(" + hints.join(", ") + ")";
            tr.appendChild(hs);
          }
          const en = document.createElement("input");
          en.type = "checkbox";
          en.checked = t.enabled !== false;
          en.title = "Offer this tool to the agent";
          en.onchange = async () => {
            try {
              await postJson(
                "/api/mcp/policy",
                {
                  server: s.name,
                  tool: t.name,
                  enabled: en.checked
                }
              );
              _mcpPolicyAt = 0;
            } catch (e) {
            }
            openMcpPanel();
          };
          tr.appendChild(en);
          const ap = document.createElement("select");
          for (const mode of ["ask", "allow"]) {
            const op = document.createElement("option");
            op.value = mode;
            op.textContent = mode === "ask" ? "always ask" : "allow in this workspace";
            ap.appendChild(op);
          }
          ap.value = t.approval === "allow" ? "allow" : "ask";
          ap.onchange = async () => {
            try {
              await postJson(
                "/api/mcp/policy",
                {
                  server: s.name,
                  tool: t.name,
                  approval: ap.value
                }
              );
              _mcpPolicyAt = 0;
            } catch (e) {
            }
          };
          tr.appendChild(ap);
          const cb = document.createElement("button");
          cb.className = "ghostbtn";
          cb.textContent = "Call";
          if (t.enabled === false) cb.disabled = true;
          cb.onclick = async () => {
            const raw = prompt(t.name + " - arguments as a JSON object:", "{}");
            if (raw === null) return;
            let args;
            try {
              args = JSON.parse(raw);
            } catch (e) {
              box.textContent = "That was not valid JSON - nothing was called.";
              return;
            }
            cb.disabled = true;
            cb.textContent = "Calling\u2026";
            try {
              const cd = await postJson(
                "/api/mcp/call",
                {
                  server: s.name,
                  tool: t.name,
                  arguments: args
                }
              );
              box.textContent = cd.error || s.name + "." + t.name + (cd.isError ? " returned an error" : "") + ":\n\n" + (cd.text || "(no text output)");
            } catch (e) {
              box.textContent = "The call failed to reach the server.";
            }
            cb.disabled = false;
            cb.textContent = "Call";
          };
          tr.appendChild(cb);
          box.appendChild(tr);
        }
      } catch (e) {
        box.textContent = "Could not reach the server.";
      }
      b.disabled = false;
      b.textContent = "Tools";
    };
    row.appendChild(b);
    const rb = document.createElement("button");
    rb.className = "ghostbtn";
    rb.textContent = "Resources";
    rb.onclick = async () => {
      rb.disabled = true;
      rb.textContent = "Calling\u2026";
      try {
        const rd = await postJson(
          "/api/mcp/resources",
          { server: s.name }
        );
        if (rd.error) {
          box.textContent = rd.error;
          return;
        }
        box.textContent = "";
        const rh = document.createElement("div");
        rh.className = "dim";
        rh.textContent = s.name + ": " + (rd.resources || []).length + " resource(s).";
        box.appendChild(rh);
        const rfRow = document.createElement("div");
        rfRow.className = "todorow";
        const rf = document.createElement("button");
        rf.className = "ghostbtn";
        rf.textContent = "\u21BB Refresh resources";
        rf.onclick = async () => {
          rf.disabled = true;
          rf.textContent = "Refreshing\u2026";
          try {
            const nd = await postJson(
              "/api/mcp/resources",
              { server: s.name, refresh: true }
            );
            if (nd.error) {
              rf.textContent = nd.error;
              return;
            }
            rb.disabled = false;
            rb.onclick();
          } catch (e) {
            rf.textContent = "Refresh failed";
          }
        };
        rfRow.appendChild(rf);
        box.appendChild(rfRow);
        for (const r of rd.resources || []) {
          const rr = document.createElement("div");
          rr.className = "todorow";
          const rl = document.createElement("span");
          rl.textContent = r.uri + (r.name ? " - " + r.name : "") + (r.mimeType ? " (" + r.mimeType + ")" : "");
          rr.appendChild(rl);
          const read = document.createElement("button");
          read.className = "ghostbtn";
          read.textContent = "Read";
          read.onclick = async () => {
            read.disabled = true;
            try {
              const cd = await postJson(
                "/api/mcp/resource",
                { server: s.name, uri: r.uri }
              );
              if (cd.error) {
                box.textContent = cd.error;
                return;
              }
              box.textContent = (cd.contents || []).map((c) => c.text != null ? c.text : "[binary content: " + c.blob_base64_chars + " base64 chars - not dumped]").join("\n\n") || "(empty resource)";
            } catch (e) {
              box.textContent = "The read failed to reach the server.";
            }
            read.disabled = false;
          };
          rr.appendChild(read);
          box.appendChild(rr);
        }
      } catch (e) {
        box.textContent = "Could not reach the server.";
      }
      rb.disabled = false;
      rb.textContent = "Resources";
    };
    row.appendChild(rb);
    const pb = document.createElement("button");
    pb.className = "ghostbtn";
    pb.textContent = "Prompts";
    pb.onclick = async () => {
      pb.disabled = true;
      pb.textContent = "Calling\u2026";
      try {
        const pd = await postJson(
          "/api/mcp/prompts",
          { server: s.name }
        );
        if (pd.error) {
          box.textContent = pd.error;
          return;
        }
        box.textContent = "";
        const ph = document.createElement("div");
        ph.className = "dim";
        ph.textContent = s.name + ": " + (pd.prompts || []).length + " prompt(s).";
        box.appendChild(ph);
        for (const p of pd.prompts || []) {
          const pr = document.createElement("div");
          pr.className = "todorow";
          const pl = document.createElement("span");
          pl.textContent = p.name + (p.description ? " - " + String(p.description).slice(0, 120) : "");
          pr.appendChild(pl);
          const use = document.createElement("button");
          use.className = "ghostbtn";
          use.textContent = "Use";
          use.onclick = async () => {
            const args = {};
            for (const a of p.arguments || []) {
              const v = prompt(
                p.name + " - " + a.name + (a.required ? " (required)" : " (optional)"),
                ""
              );
              if (v === null) return;
              if (v !== "") args[a.name] = v;
            }
            use.disabled = true;
            try {
              const gd = await postJson(
                "/api/mcp/prompt",
                {
                  server: s.name,
                  name: p.name,
                  arguments: args
                }
              );
              box.textContent = gd.error || (gd.messages || []).map((m) => (m.role ? m.role + ": " : "") + m.text).join("\n\n") || "(no messages)";
              if (!gd.error) {
                const note = document.createElement("div");
                note.className = "dim";
                note.textContent = "Reopen MCP servers to use another prompt.";
                box.appendChild(note);
              }
            } catch (e) {
              box.textContent = "The get failed to reach the server.";
            }
            use.disabled = false;
          };
          pr.appendChild(use);
          box.appendChild(pr);
        }
      } catch (e) {
        box.textContent = "Could not reach the server.";
      }
      pb.disabled = false;
      pb.textContent = "Prompts";
    };
    row.appendChild(pb);
    box.appendChild(row);
  }
  renderMcpManage(box);
}
var toolMcpBtn = $("toolMcp");
if (toolMcpBtn)
  toolMcpBtn.onclick = () => {
    hideTools();
    openMcpPanel();
  };
async function gitProofRun(url, btn, busyText) {
  const old = btn.textContent;
  btn.disabled = true;
  btn.textContent = busyText;
  try {
    const d = await postJson(url, {});
    $("gitLog").textContent = d.error || (d.output || "(no output)");
  } catch (e) {
    $("gitLog").textContent = "The run failed to reach the server.";
  }
  btn.disabled = false;
  btn.textContent = old;
}
var gitGhostReviewBtn = $("gitGhostReview");
if (gitGhostReviewBtn)
  gitGhostReviewBtn.onclick = () => gitProofRun("/api/git/review", gitGhostReviewBtn, "\u2026");
var gitGhostScopeBtn = $("gitGhostScope");
if (gitGhostScopeBtn)
  gitGhostScopeBtn.onclick = () => gitProofRun("/api/git/scope", gitGhostScopeBtn, "\u2026");
var _mcpPolicyCache = null;
var _mcpPolicyAt = 0;
async function mcpRunPolicy() {
  if (_mcpPolicyCache && Date.now() - _mcpPolicyAt < 3e4)
    return _mcpPolicyCache;
  try {
    const d = await (await fetch("/api/mcp/policy")).json();
    _mcpPolicyCache = d && d.servers || {};
  } catch (e) {
    _mcpPolicyCache = {};
  }
  _mcpPolicyAt = Date.now();
  return _mcpPolicyCache;
}
async function mcpRunRefusal(act) {
  const pol = await mcpRunPolicy();
  const srv = pol[act.server];
  if (!srv) return null;
  if (srv.enabled === false)
    return "the MCP server '" + act.server + "' is disabled in this workspace.";
  const tool = (srv.tools || {})[act.tool];
  if (tool && tool.enabled === false)
    return "the MCP tool '" + act.server + "." + act.tool + "' is disabled in this workspace.";
  return null;
}
async function mcpRunAllowed(act) {
  const pol = await mcpRunPolicy();
  const srv = pol[act.server];
  const tool = srv && (srv.tools || {})[act.tool];
  return !!(tool && tool.approval === "allow");
}
function mcpManageRow(box) {
  const row = document.createElement("div");
  row.className = "todorow";
  box.appendChild(row);
  return row;
}
function mcpManageNote(box, text) {
  const d = document.createElement("div");
  d.className = "dim";
  d.textContent = text;
  box.appendChild(d);
  return d;
}
async function renderMcpManage(box) {
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = "Add and manage servers. Servers you add here live in your user config (app data), not in the workspace. Header values (tokens) are stored separately in app data and are never shown back here.";
  box.appendChild(head);
  let cfg = null;
  try {
    cfg = await (await fetch("/api/mcp/config")).json();
  } catch (e) {
  }
  if (cfg && cfg.active_config && !cfg.active_is_user)
    mcpManageNote(box, "Note: this workspace has its own MCP config (" + cfg.active_config + "), which takes precedence over your user config.");
  try {
    const cd = await (await fetch("/api/mcp/catalog")).json();
    for (const item of cd && cd.catalog || []) {
      const row = mcpManageRow(box);
      const lab = document.createElement("span");
      lab.textContent = item.name + " - " + item.blurb + " [" + item.label + "; needs " + item.runtime + "]";
      row.appendChild(lab);
      const add = document.createElement("button");
      add.className = "ghostbtn";
      add.textContent = "Add";
      add.onclick = async () => {
        add.disabled = true;
        try {
          const d = await postJson(
            "/api/mcp/config/server",
            { name: item.id, entry: item.entry }
          );
          add.textContent = d.error || "Added";
          if (!d.error) openMcpPanel();
        } catch (e) {
          add.textContent = "Add failed";
        }
      };
      row.appendChild(add);
    }
  } catch (e) {
  }
  if (cfg) {
    for (const s of cfg.servers || []) {
      const row = mcpManageRow(box);
      const lab = document.createElement("span");
      lab.textContent = s.name + " (" + s.transport + ") [" + s.label + "]" + (s.header_names && s.header_names.length ? " headers: " + s.header_names.join(", ") : "") + (s.oauth ? " OAuth" : "");
      row.appendChild(lab);
      const del = document.createElement("button");
      del.className = "ghostbtn";
      del.textContent = "Remove";
      del.onclick = async () => {
        del.disabled = true;
        try {
          await postJson(
            "/api/mcp/config/delete",
            { name: s.name }
          );
        } catch (e) {
        }
        openMcpPanel();
      };
      row.appendChild(del);
    }
  }
  const impNote = mcpManageNote(
    box,
    "Import: paste an mcpServers config (Claude / Cursor format). Invalid entries are reported, never silently dropped."
  );
  const ta = document.createElement("textarea");
  ta.rows = 4;
  ta.cols = 60;
  ta.placeholder = '{"mcpServers": {...}}';
  box.appendChild(ta);
  const impRow = mcpManageRow(box);
  const impBtn = document.createElement("button");
  impBtn.className = "ghostbtn";
  impBtn.textContent = "Import";
  const impOut = document.createElement("span");
  impBtn.onclick = async () => {
    impBtn.disabled = true;
    try {
      const d = await postJson(
        "/api/mcp/config/import",
        { text: ta.value }
      );
      if (d.error) {
        impOut.textContent = d.error;
      } else {
        const errs = Object.entries(d.errors || {}).map(([k, v]) => k + ": " + v).join("; ");
        impOut.textContent = "Imported: " + ((d.imported || []).join(", ") || "none") + (errs ? ". Problems: " + errs : "");
        if ((d.imported || []).length) openMcpPanel();
      }
    } catch (e) {
      impOut.textContent = "Import failed";
    }
    impBtn.disabled = false;
  };
  impRow.appendChild(impBtn);
  impRow.appendChild(impOut);
  mcpManageNote(box, "Add your own server:");
  const form = document.createElement("div");
  box.appendChild(form);
  const mk = (label, ph) => {
    const row = mcpManageRow(form);
    const l = document.createElement("span");
    l.textContent = label;
    row.appendChild(l);
    const inp = document.createElement("input");
    inp.type = "text";
    if (ph) inp.placeholder = ph;
    row.appendChild(inp);
    return inp;
  };
  const fName = mk("Name", "my-server");
  const fKind = document.createElement("select");
  for (const [v, t] of [
    ["command", "Command (stdio)"],
    ["url", "URL (http)"]
  ]) {
    const op = document.createElement("option");
    op.value = v;
    op.textContent = t;
    fKind.appendChild(op);
  }
  const kindRow = mcpManageRow(form);
  const kindLab = document.createElement("span");
  kindLab.textContent = "Type";
  kindRow.appendChild(kindLab);
  kindRow.appendChild(fKind);
  const kindNote = mcpManageNote(
    form,
    "A command server runs commands on this computer. A URL server is a remote server."
  );
  const fCmd = mk("Command", "npx");
  const fArgs = mk("Args (JSON list)", '["-y", "pkg"]');
  const fUrl = mk("URL", "https://example.com/mcp");
  const fHdrName = mk("Header name", "Authorization");
  const fHdrVal = mk("Header value (token)", "Bearer ...");
  fHdrVal.type = "password";
  const oauthRow = mcpManageRow(form);
  const fOauth = document.createElement("input");
  fOauth.type = "checkbox";
  oauthRow.appendChild(fOauth);
  const oauthLab = document.createElement("span");
  oauthLab.textContent = "Use OAuth sign-in (URL servers; connect from the server list after adding)";
  oauthRow.appendChild(oauthLab);
  const addRow = mcpManageRow(form);
  const addBtn = document.createElement("button");
  addBtn.className = "ghostbtn";
  addBtn.textContent = "Add server";
  const addOut = document.createElement("span");
  addBtn.onclick = async () => {
    const entry = {};
    if (fKind.value === "url") {
      entry.url = fUrl.value.trim();
      if (fOauth.checked) entry.oauth = true;
    } else {
      entry.command = fCmd.value.trim();
      const raw = fArgs.value.trim();
      if (raw) {
        try {
          entry.args = JSON.parse(raw);
        } catch (e) {
          addOut.textContent = "Args must be a JSON list.";
          return;
        }
      }
    }
    if (fHdrVal.value)
      entry.headers = {
        [fHdrName.value.trim() || "Authorization"]: fHdrVal.value
      };
    addBtn.disabled = true;
    try {
      const d = await postJson(
        "/api/mcp/config/server",
        { name: fName.value.trim(), entry }
      );
      if (d.error) addOut.textContent = d.error;
      else {
        addOut.textContent = "Added";
        openMcpPanel();
      }
    } catch (e) {
      addOut.textContent = "Add failed";
    }
    addBtn.disabled = false;
  };
  addRow.appendChild(addBtn);
  addRow.appendChild(addOut);
}
async function openApprovePanel() {
  hideTools();
  $("todoTitle").textContent = "Approve queue";
  $("todoResults").textContent = "Loading the queue\u2026";
  $("todoPanel").classList.remove("hidden");
  const box = $("todoResults");
  let d;
  try {
    d = await (await fetch("/api/approve/list")).json();
  } catch (e) {
    box.textContent = "Could not reach the server.";
    return;
  }
  box.textContent = "";
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = d.error ? d.error : (d.items || []).length + " request(s) waiting. Nothing here executes on its own: approving records your decision and only then does the IDE carry out that one action.";
  box.appendChild(head);
  if ((d.items || []).length > 1) {
    const denyRow = document.createElement("div");
    denyRow.className = "todorow";
    const db = document.createElement("button");
    db.className = "ghostbtn";
    db.textContent = "Deny all " + d.items.length + " waiting";
    db.onclick = async () => {
      if (!confirm("Deny all " + d.items.length + " waiting requests? Nothing will execute."))
        return;
      db.disabled = true;
      db.textContent = "Denying\u2026";
      let done = 0;
      for (const it of d.items) {
        try {
          const r = await postJson(
            "/api/approve/decide",
            { id: it.id, decision: "deny" }
          );
          if (!r.error) done++;
        } catch (e) {
        }
      }
      box.textContent = "Denied " + done + " of " + d.items.length + " requests. Nothing was executed.";
    };
    denyRow.appendChild(db);
    box.appendChild(denyRow);
  }
  const kindOf = (it) => {
    const a = String(it.action || "");
    if (a.startsWith("Run command")) return "run";
    if (a.startsWith("Delete")) return "delete";
    if (a.startsWith("Call MCP")) return "mcp";
    if (a.startsWith("Write")) return "write";
    return "other";
  };
  if ((d.items || []).length > 1) {
    const bar = document.createElement("div");
    bar.className = "todorow";
    const kinds = [
      ["all", "All"],
      ["run", "Run"],
      ["delete", "Delete"],
      ["mcp", "MCP"],
      ["write", "Write"],
      ["other", "Other"]
    ];
    for (const [k, label] of kinds) {
      const fb = document.createElement("button");
      fb.className = "ghostbtn";
      fb.textContent = label;
      fb.onclick = () => {
        for (const r2 of box.querySelectorAll(
          ".todorow[data-kind]"
        ))
          r2.style.display = k === "all" || r2.dataset.kind === k ? "" : "none";
      };
      bar.appendChild(fb);
    }
    box.appendChild(bar);
    const search = document.createElement("input");
    search.type = "search";
    search.placeholder = "Filter by text\u2026";
    search.addEventListener("input", () => {
      const q = search.value.trim().toLowerCase();
      for (const r2 of box.querySelectorAll(
        ".todorow[data-kind]"
      ))
        r2.style.display = !q || r2.textContent.toLowerCase().includes(q) ? "" : "none";
    });
    box.appendChild(search);
  }
  for (const it of d.items || []) {
    const row = document.createElement("div");
    row.className = "todorow";
    row.dataset.kind = kindOf(it);
    const label = document.createElement("span");
    let ageTxt = "";
    if (it.ingested_at) {
      const t = Date.parse(it.ingested_at);
      if (!isNaN(t)) {
        const m = Math.max(
          0,
          Math.round((Date.now() - t) / 6e4)
        );
        ageTxt = " - waiting " + (m < 60 ? m + "m" : Math.round(m / 60) + "h");
      }
    }
    label.textContent = it.action + " - risk " + it.risk + ageTxt + " - " + (it.summary || "");
    row.appendChild(label);
    const cpAct = document.createElement("button");
    cpAct.className = "ghostbtn";
    cpAct.textContent = "\u{1F4CB}";
    cpAct.title = "Copy this request's action text";
    cpAct.onclick = async () => {
      try {
        await navigator.clipboard.writeText(
          label.textContent
        );
        cpAct.textContent = "\u2713";
        setTimeout(() => {
          cpAct.textContent = "\u{1F4CB}";
        }, 1200);
      } catch (e) {
        alert("Clipboard was not available here.");
      }
    };
    row.appendChild(cpAct);
    for (const dec of ["approve", "deny"]) {
      const b = document.createElement("button");
      b.className = "ghostbtn";
      b.textContent = dec === "approve" ? "Approve" : "Deny";
      b.onclick = async () => {
        b.disabled = true;
        b.textContent = "\u2026";
        try {
          const r = await postJson(
            "/api/approve/decide",
            { id: it.id, decision: dec }
          );
          box.textContent = r.error || (dec === "approve" ? r.executed ? "Approved and carried out: " + r.output : "Approved and recorded. " + (r.output || "") : "Denied and recorded. Nothing was executed.");
          if (!r.error) {
            const note = document.createElement("div");
            note.className = "dim";
            note.textContent = "Reopen the Approve queue to decide the rest.";
            box.appendChild(note);
          }
        } catch (e) {
          box.textContent = "Could not reach the server.";
        }
      };
      row.appendChild(b);
    }
    box.appendChild(row);
  }
  if ((d.items || []).length >= 2) {
    const bulk = document.createElement("div");
    for (const dec of ["approve", "deny"]) {
      const b = document.createElement("button");
      b.className = "ghostbtn";
      b.textContent = dec === "approve" ? "Approve all" : "Deny all";
      b.onclick = async () => {
        b.disabled = true;
        b.textContent = "Working\u2026";
        const lines = [];
        for (const it of d.items) {
          try {
            const r = await postJson(
              "/api/approve/decide",
              { id: it.id, decision: dec }
            );
            lines.push(it.id + ": " + (r.error || (r.executed ? "carried out - " + r.output : dec === "approve" ? "recorded - " + (r.output || "") : "denied, not executed")));
          } catch (e) {
            lines.push(it.id + ": could not reach the server");
          }
        }
        box.textContent = lines.join("\n");
      };
      bulk.appendChild(b);
    }
    box.appendChild(bulk);
  }
  const auditB = document.createElement("button");
  auditB.className = "ghostbtn";
  auditB.textContent = "Audit the store";
  auditB.onclick = async () => {
    try {
      const a = await (await fetch("/api/approve/audit")).json();
      box.textContent = a.error || (a.output || "(no output)");
    } catch (e) {
      box.textContent = "Could not reach the server.";
    }
  };
  box.appendChild(auditB);
  for (const r of (d.results || []).slice().reverse()) {
    const row = document.createElement("div");
    row.className = "dim";
    row.textContent = "\xB7 " + r.decision + " " + r.id + (r.executed ? " - executed: " : " - ") + (r.output || "");
    box.appendChild(row);
  }
}
var toolApproveBtn = $("toolApprove");
if (toolApproveBtn)
  toolApproveBtn.onclick = () => {
    hideTools();
    openApprovePanel();
  };
async function renderWorktrees() {
  const box = $("wtList");
  if (!box) return;
  let d;
  try {
    d = await (await fetch("/api/git/worktrees")).json();
  } catch (e) {
    return;
  }
  if (d.error) {
    box.textContent = d.error;
    return;
  }
  let cur = "";
  try {
    const w = await (await fetch("/api/workspace")).json();
    cur = w.workspace || "";
  } catch (e) {
  }
  box.textContent = "";
  for (const t of d.worktrees || []) {
    const row = document.createElement("div");
    row.className = "todorow";
    const label = document.createElement("span");
    label.textContent = t.path.split("/").pop() + (t.branch ? " - " + t.branch : "") + (t.path === cur ? " (open)" : "");
    row.appendChild(label);
    if (t.path !== cur) {
      const open = document.createElement("button");
      open.className = "ghostbtn";
      open.textContent = "Open";
      open.onclick = () => switchWorkspace(t.path);
      row.appendChild(open);
      const rm = document.createElement("button");
      rm.className = "ghostbtn";
      rm.textContent = "Remove";
      rm.onclick = async () => {
        const r = await postJson(
          "/api/git/worktree/remove",
          { path: t.path }
        );
        if (r.error) alert(r.error);
        renderWorktrees();
      };
      row.appendChild(rm);
    }
    box.appendChild(row);
  }
}
var wtAddBtn = $("wtAdd");
if (wtAddBtn)
  wtAddBtn.onclick = async () => {
    const name = ($("wtName").value || "").trim();
    if (!name) return;
    const r = await postJson(
      "/api/git/worktree/add",
      { name }
    );
    if (r.error) {
      alert(r.error);
      return;
    }
    $("wtName").value = "";
    renderWorktrees();
  };
var watchBase = null;
var watchChanged = /* @__PURE__ */ new Set();
var gitDirtyPaths = /* @__PURE__ */ new Set();
function watchSnapshot(files) {
  const m = /* @__PURE__ */ new Map();
  for (const f of files)
    if (f.type === "file")
      m.set(f.path, (f.mtime || 0) + ":" + (f.size || 0));
  return m;
}
var watchNote = "";
function watchObserve(files) {
  watchBase = watchSnapshot(files);
  const feed = $("watchFeed");
  if (feed) {
    feed.textContent = watchNote;
    watchNote = "";
  }
}
async function reloadOpenTab(p) {
  try {
    const r = await fetch("/api/file?path=" + encodeURIComponent(p));
    const d = await r.json();
    if (d.error || d.content == null) return false;
    await ensureLazyLang(p);
    tabStates.set(p, EditorState.create({
      doc: d.content,
      extensions: baseExtensions(p, isLargeFileSize(d.content.length))
    }));
    tabDirty.set(p, false);
    if (p === currentFile) activateTab(p);
    return true;
  } catch (e) {
    return false;
  }
}
async function watchTick() {
  if (!watchBase || document.visibilityState !== "visible")
    return;
  try {
    const r = await fetch("/api/files");
    const d = await r.json();
    const now = watchSnapshot(d.files || []);
    const changed = [];
    const modified = [];
    for (const [p, sig] of now)
      if (watchBase.has(p) && watchBase.get(p) !== sig)
        modified.push(p);
      else if (!watchBase.has(p)) changed.push(p + " (new)");
    for (const p of watchBase.keys())
      if (!now.has(p)) changed.push(p + " (gone)");
    const reloaded = [];
    for (const p of modified) {
      const isOpen = tabStates.has(p);
      const isDirty = p === currentFile ? dirty : !!tabDirty.get(p);
      if (isOpen && !isDirty && await reloadOpenTab(p))
        reloaded.push(p);
      else changed.push(p);
    }
    for (const entry of changed) {
      const p = entry.replace(/ \((new|gone)\)$/, "");
      if (entry.endsWith(" (gone)")) watchChanged.delete(p);
      else watchChanged.add(p);
    }
    for (const p of reloaded) watchChanged.delete(p);
    if (changed.length || reloaded.length) loadFiles();
    if (reloaded.length && reloaded.includes(currentFile))
      watchNote = "\u21BB Reloaded " + currentFile.split("/").pop() + " (changed on disk)";
    const feed = $("watchFeed");
    if (feed && changed.length) {
      feed.textContent = "\u21BB Changed on disk: ";
      changed.slice(0, 4).forEach((entry, i) => {
        const gone = entry.endsWith(" (gone)");
        const p = entry.replace(/ \((new|gone)\)$/, "");
        if (i) feed.appendChild(
          document.createTextNode(", ")
        );
        if (gone) {
          feed.appendChild(document.createTextNode(entry));
        } else {
          const link = document.createElement("a");
          link.href = "#";
          link.textContent = entry;
          link.onclick = (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            openFile(p);
          };
          feed.appendChild(link);
        }
      });
      if (changed.length > 4)
        feed.appendChild(document.createTextNode(
          " (+" + (changed.length - 4) + " more)"
        ));
      feed.appendChild(document.createTextNode(
        " - tap to refresh"
      ));
      feed.style.cursor = "pointer";
      feed.onclick = () => loadFiles();
    } else if (feed && watchNote) {
      feed.textContent = watchNote;
      watchNote = "";
    }
  } catch (e) {
  }
}
setInterval(watchTick, 8e3);
function askGhostWith(lead, text) {
  const box = $("chatText");
  if (!box) return;
  box.value = lead + "\n\n" + (text || "").slice(0, 6e3);
  box.focus();
}
function boardSummaryLine(d) {
  const proj = (d && d.projects || [])[0];
  if (!proj) return "";
  let ok = 0, stale = 0;
  const attn = [];
  for (const s of proj.sections || []) {
    if (s.state === "ok") ok++;
    else if (s.state === "absent") stale++;
    else attn.push(s.tool || s.name || "section");
  }
  let line = proj.name + ": " + ok + " verified";
  if (attn.length)
    line += ", " + attn.length + " need attention (" + attn.slice(0, 3).join(", ") + ")";
  if (stale) line += ", " + stale + " stale";
  return line;
}
async function openBoardPanel() {
  hideTools();
  $("todoTitle").textContent = "Ecosystem board";
  $("todoResults").textContent = "Building the board\u2026";
  $("todoPanel").classList.remove("hidden");
  const box = $("todoResults");
  let d;
  try {
    d = await postJson("/api/eco/board", {});
  } catch (e) {
    box.textContent = "Could not reach the server.";
    return;
  }
  if (d.error) {
    box.textContent = d.error;
    return;
  }
  const proj = (d.projects || [])[0];
  box.textContent = "";
  if (!proj) {
    box.textContent = "No board model for this workspace.";
    return;
  }
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = proj.name + " - board column: " + proj.column + ". " + (proj.column_reason || "");
  box.appendChild(head);
  for (const p of (d.projects || []).slice(1)) {
    const row = document.createElement("div");
    row.className = "dim";
    row.textContent = p.name + " - board column: " + p.column + ".";
    box.appendChild(row);
  }
  const gitRow = document.createElement("div");
  gitRow.className = "todorow";
  const gitB = document.createElement("button");
  gitB.className = "ghostbtn";
  gitB.textContent = "Open Git panel";
  gitB.onclick = () => {
    $("todoPanel").classList.add("hidden");
    const vg = $("viewGit");
    if (vg) vg.click();
  };
  gitRow.appendChild(gitB);
  box.appendChild(gitRow);
  const askRow = document.createElement("div");
  askRow.className = "todorow";
  const askB = document.createElement("button");
  askB.className = "ghostbtn";
  askB.textContent = "\u{1F4AC} Ask Ghost about this board";
  askB.onclick = () => {
    $("todoPanel").classList.add("hidden");
    askGhostWith(
      "Board check",
      "The studio board says: " + boardSummaryLine(d) + ". What should I do next on this project?"
    );
  };
  askRow.appendChild(askB);
  box.appendChild(askRow);
  try {
    const lg = await (await fetch("/api/git/log")).json();
    const top = (lg.commits || [])[0];
    if (top) {
      const lc = document.createElement("div");
      lc.className = "dim";
      lc.textContent = "Last commit: " + top.hash + " " + top.subject;
      box.appendChild(lc);
    }
  } catch (e) {
  }
  const groups = {
    "Verified": [],
    "Attention": [],
    "Stale": []
  };
  for (const s of proj.sections || []) {
    const g = s.state === "ok" ? "Verified" : s.state === "absent" ? "Stale" : "Attention";
    groups[g].push(s);
  }
  for (const g of ["Verified", "Attention", "Stale"]) {
    if (!groups[g].length) continue;
    const h = document.createElement("div");
    h.textContent = g + " (" + groups[g].length + ")";
    box.appendChild(h);
    for (const s of groups[g]) {
      const row = document.createElement("div");
      row.className = "todorow";
      const label = document.createElement("span");
      label.textContent = s.tool + " - " + (s.state === "absent" ? "no report yet" : s.summary || s.state) + (s.when ? " (" + String(s.when).slice(0, 10) + ")" : "");
      row.appendChild(label);
      if (s.source) {
        const open = document.createElement("button");
        open.className = "ghostbtn";
        open.textContent = "Open report";
        open.onclick = () => {
          $("todoPanel").classList.add("hidden");
          openFile(s.source);
        };
        row.appendChild(open);
      }
      box.appendChild(row);
    }
  }
  const runRow = document.createElement("div");
  const runNote = document.createElement("div");
  runNote.className = "dim";
  runNote.textContent = "Run a report now:";
  runRow.appendChild(runNote);
  for (const [label, url] of [
    ["Verify", "/api/verify/run"],
    ["Verdict", "/api/git/review"],
    ["Scope", "/api/git/scope"]
  ]) {
    const b = document.createElement("button");
    b.className = "ghostbtn";
    b.textContent = label;
    b.onclick = async () => {
      b.disabled = true;
      b.textContent = "Running\u2026";
      try {
        const d2 = await postJson(url, {});
        if (d2.error) {
          runNote.textContent = label + ": " + d2.error;
          b.disabled = false;
          b.textContent = label;
          return;
        }
        openBoardPanel();
      } catch (e) {
        runNote.textContent = label + ": could not reach the server.";
        b.disabled = false;
        b.textContent = label;
      }
    };
    runRow.appendChild(b);
  }
  box.appendChild(runRow);
}
var toolBoardBtn = $("toolBoard");
if (toolBoardBtn)
  toolBoardBtn.onclick = () => {
    hideTools();
    openBoardPanel();
  };
var toolTasksBtn = $("toolTasks");
if (toolTasksBtn)
  toolTasksBtn.onclick = () => {
    hideTools();
    openTasksPanel();
  };
var toolSupervisionBtn = $("toolSupervision");
if (toolSupervisionBtn)
  toolSupervisionBtn.onclick = () => {
    hideTools();
    openSupervisionPanel();
  };
var dataPanePath = "";
async function maybeDataView(path, content) {
  const pane = $("dataPane");
  if (!pane) return;
  dataPanePath = path;
  const lower = (path || "").toLowerCase();
  let tool = null;
  if (/\.(csv|tsv)$/.test(lower)) tool = "ghostdata";
  else if (/\.json$/.test(lower)) {
    let c = content;
    if (c == null) {
      try {
        const r = await fetch("/api/file?path=" + encodeURIComponent(path));
        const dd = await r.json();
        c = dd.content || "";
      } catch (e) {
        c = "";
      }
    }
    tool = /"openapi"|"swagger"|"\$schema"|"jsonschema"/.test(c.slice(0, 4e3)) || /schema/.test(lower) ? "ghostschema" : "ghostdata";
  }
  if (!tool) {
    pane.classList.add("hidden");
    return;
  }
  try {
    const d = await postJson(
      "/api/eco/toolrun",
      { tool, path }
    );
    if (d.error) {
      pane.classList.add("hidden");
      return;
    }
    $("dataTitle").textContent = (tool === "ghostdata" ? "\u{1F4CA} GhostData - " : "\u{1F9E9} GhostSchema - ") + path;
    $("dataOut").textContent = d.output || "(no output)";
    pane.classList.remove("hidden");
  } catch (e) {
    pane.classList.add("hidden");
  }
}
var dataCloseBtn = $("dataClose");
if (dataCloseBtn)
  dataCloseBtn.onclick = () => $("dataPane").classList.add("hidden");
var dataAskBtn = $("dataAsk");
if (dataAskBtn)
  dataAskBtn.onclick = () => askGhostWith(
    "Explain this data report and anything unusual in it:",
    $("dataOut").textContent
  );
var dataPackBtn = $("dataPack");
if (dataPackBtn)
  dataPackBtn.onclick = async () => {
    if (!dataPanePath) return;
    dataPackBtn.disabled = true;
    try {
      const d = await postJson(
        "/api/eco/datapack",
        { path: dataPanePath }
      );
      $("dataTitle").textContent = "\u{1F4E6} GhostData pack - " + dataPanePath;
      $("dataOut").textContent = d.error || d.output || "(no output)";
    } catch (e) {
      $("dataOut").textContent = "The pack failed to reach the server.";
    }
    dataPackBtn.disabled = false;
  };
var dataPacksBtn = $("dataPacks");
if (dataPacksBtn)
  dataPacksBtn.onclick = async () => {
    try {
      const d = await postJson("/api/eco/datapacks", {});
      if (d.error) {
        $("dataOut").textContent = d.error;
        return;
      }
      const packs = d.packs || [];
      $("dataTitle").textContent = "\u{1F5C2} GhostData packs in this workspace";
      if (!packs.length) {
        $("dataOut").textContent = "No packs yet. Build one with Pack.";
        return;
      }
      $("dataOut").textContent = packs.map((p) => p.name + " - " + p.files + " file(s)").join("\n") + "\n\nTo delete one, tap Packs again and type its exact name.";
      const name = prompt(
        "Delete a pack? Type its exact name (blank cancels):",
        ""
      );
      if (!name) return;
      const r = await postJson(
        "/api/eco/datapack/delete",
        { name }
      );
      $("dataOut").textContent = r.error || "Deleted " + name + ".";
    } catch (e) {
      $("dataOut").textContent = "The packs list failed to reach the server.";
    }
  };
var dataPackViewBtn = $("dataPackView");
if (dataPackViewBtn)
  dataPackViewBtn.onclick = async () => {
    const name = prompt(
      "Pack name to view (exact, e.g. data-pack-sales):",
      ""
    );
    if (!name) return;
    try {
      const d = await postJson(
        "/api/eco/datapack/view",
        { name }
      );
      $("dataTitle").textContent = "\u{1F441} " + name;
      $("dataOut").textContent = d.error || d.output || "(empty pack summary)";
      $("dataPane").classList.remove("hidden");
    } catch (e) {
      $("dataOut").textContent = "The pack view failed to reach the server.";
    }
  };
var runSliceBtn = $("runSlice");
if (runSliceBtn)
  runSliceBtn.onclick = async () => {
    const text = $("runOut").textContent || "";
    runSliceBtn.disabled = true;
    try {
      const d = await postJson("/api/eco/slicelog", { text });
      if (d.error) {
        alert(d.error);
        return;
      }
      $("runTitle").textContent = "Incident pack (GhostLogs)";
      $("runOut").textContent = d.output || "(no output)";
    } catch (e) {
      alert("The slice failed to reach the server.");
    }
    runSliceBtn.disabled = false;
  };
var runAskBtn = $("runAsk");
if (runAskBtn)
  runAskBtn.onclick = () => askGhostWith(
    "Explain this output and what to do about it:",
    $("runOut").textContent
  );
var runSaveBtn = $("runSave");
if (runSaveBtn)
  runSaveBtn.onclick = () => {
    const blob = new Blob(
      [$("runOut").textContent || ""],
      { type: "text/plain" }
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ghostide-output-" + (/* @__PURE__ */ new Date()).toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".log";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
  };
var runCopyBtn = $("runCopy");
if (runCopyBtn)
  runCopyBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(
        $("runTitle").textContent || ""
      );
      runCopyBtn.textContent = "\u2713 Copied";
      setTimeout(() => {
        runCopyBtn.textContent = "\u{1F4CB} Copy summary";
      }, 1200);
    } catch (e) {
      alert("Clipboard was not available here.");
    }
  };
function saveTrail(task, trail, elapsedS) {
  if (!trail || !trail.length) return;
  const body = { task, trail };
  if (typeof elapsedS === "number" && elapsedS >= 0)
    body.elapsed_s = Math.round(elapsedS);
  postJson("/api/eco/replay/save", body).catch(() => {
  });
}
async function studioCall(tool, verb, arg) {
  try {
    const d = await postJson(
      "/api/eco/studio",
      { tool, verb, arg: arg || "" }
    );
    return d.error || d.output || "(no output)";
  } catch (e) {
    return "Could not reach the server.";
  }
}
function studioPanel(title) {
  hideTools();
  $("todoTitle").textContent = title;
  $("todoResults").textContent = "Loading\u2026";
  $("todoPanel").classList.remove("hidden");
  return $("todoResults");
}
async function openRecipesPanel() {
  const box = studioPanel("Recipes shelf");
  const out = await studioCall("ghostrecipes", "list");
  let items = [];
  try {
    items = JSON.parse(out);
  } catch (e) {
    box.textContent = out;
    return;
  }
  box.textContent = "";
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = items.length + " recipe(s) in the library (workspace recipes/ first). Recipes are data-only checklists - rendering one never runs its steps.";
  box.appendChild(head);
  const rendersBtn = document.createElement("button");
  rendersBtn.className = "ghostbtn";
  rendersBtn.textContent = "Recent renders";
  rendersBtn.onclick = async () => {
    const out2 = await studioCall("ghostrecipes", "renders");
    let renders = null;
    try {
      renders = JSON.parse(out2);
    } catch (e) {
    }
    if (!Array.isArray(renders)) {
      box.textContent = out2;
      return;
    }
    box.textContent = "";
    const rh = document.createElement("div");
    rh.className = "dim";
    rh.textContent = renders.length ? renders.length + " render(s) in .ghostide, newest first. Open reads the checklist." : "No renders yet in this workspace.";
    box.appendChild(rh);
    for (const r of renders) {
      const row = document.createElement("div");
      row.className = "todorow";
      const lab = document.createElement("span");
      lab.textContent = r.name + " - " + r.size + " B";
      row.appendChild(lab);
      const ob = document.createElement("button");
      ob.className = "ghostbtn";
      ob.textContent = "Open";
      ob.onclick = () => openFile(".ghostide/" + r.name);
      row.appendChild(ob);
      box.appendChild(row);
    }
  };
  box.appendChild(rendersBtn);
  for (const r of items) {
    const row = document.createElement("div");
    row.className = "todorow";
    const label = document.createElement("span");
    label.textContent = r.id + " - " + (r.name || "") + " (" + (r.steps != null ? r.steps : "?") + " steps)";
    row.appendChild(label);
    for (const verb of ["show", "validate", "render"]) {
      const b = document.createElement("button");
      b.className = "ghostbtn";
      b.textContent = verb[0].toUpperCase() + verb.slice(1);
      b.onclick = async () => {
        box.textContent = await studioCall(
          "ghostrecipes",
          verb,
          r.id
        );
      };
      row.appendChild(b);
    }
    box.appendChild(row);
  }
}
async function openLeadsPanel() {
  const box = studioPanel("Leads");
  const render = async () => {
    const out = await studioCall("ghostleads", "list");
    let items = [];
    try {
      items = JSON.parse(out);
    } catch (e) {
      box.textContent = "";
      const note = document.createElement("div");
      note.textContent = out;
      box.appendChild(note);
      const inp = document.createElement("input");
      inp.placeholder = "CSV or JSON file in the workspace";
      box.appendChild(inp);
      const imp = document.createElement("button");
      imp.className = "ghostbtn";
      imp.textContent = "Import";
      imp.onclick = async () => {
        box.textContent = await studioCall(
          "ghostleads",
          "import",
          inp.value.trim()
        );
      };
      box.appendChild(imp);
      return;
    }
    box.textContent = "";
    const head = document.createElement("div");
    head.className = "dim";
    head.textContent = items.length + " lead(s), ranked by score. Packs are drafts only - nothing is ever sent from here.";
    box.appendChild(head);
    const score = document.createElement("button");
    score.className = "ghostbtn";
    score.textContent = "Re-score";
    score.onclick = async () => {
      await studioCall("ghostleads", "score");
      render();
    };
    box.appendChild(score);
    for (const l of items) {
      const row = document.createElement("div");
      row.className = "todorow";
      const label = document.createElement("span");
      label.textContent = l.name + " - " + l.score + " (tier " + l.tier + ")" + (l.town ? " - " + l.town : "") + (l.trade ? " - " + l.trade : "");
      row.appendChild(label);
      const pack = document.createElement("button");
      pack.className = "ghostbtn";
      pack.textContent = "Pack";
      pack.onclick = async () => {
        box.textContent = await studioCall(
          "ghostleads",
          "pack",
          l.name
        );
      };
      row.appendChild(pack);
      box.appendChild(row);
    }
  };
  render();
}
async function openQuotePanel() {
  const box = studioPanel("QuoteShot");
  box.textContent = "";
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = "Open a QuoteShot job folder from this workspace. Quotes render fully offline from the job's own items and price book.";
  box.appendChild(head);
  const inp = document.createElement("input");
  inp.placeholder = "job folder (e.g. job1)";
  box.appendChild(inp);
  const out = document.createElement("div");
  for (const verb of ["show", "items", "render"]) {
    const b = document.createElement("button");
    b.className = "ghostbtn";
    b.textContent = verb[0].toUpperCase() + verb.slice(1);
    b.onclick = async () => {
      out.textContent = await studioCall(
        "quoteshot",
        verb,
        inp.value.trim()
      );
    };
    box.appendChild(b);
  }
  box.appendChild(out);
}
async function openPackListPanel() {
  const box = studioPanel("Data packs");
  let d;
  try {
    d = await postJson("/api/eco/datapacks", {});
  } catch (e) {
    box.textContent = "Could not reach the server.";
    return;
  }
  box.textContent = "";
  const packs = d && d.packs || [];
  if (!packs.length) {
    box.textContent = "No data packs in this workspace yet. Open a data file and use Pack to build one.";
    return;
  }
  for (const pack of packs) {
    const name = pack.name;
    const row = document.createElement("div");
    row.className = "todorow";
    const lab = document.createElement("span");
    lab.textContent = name;
    row.appendChild(lab);
    const vb = document.createElement("button");
    vb.className = "ghostbtn";
    vb.textContent = "View";
    vb.onclick = async () => {
      vb.disabled = true;
      try {
        const v = await postJson(
          "/api/eco/datapack/view",
          { name }
        );
        box.textContent = "";
        const head = document.createElement("div");
        head.className = "dim";
        head.textContent = name;
        box.appendChild(head);
        const cp = document.createElement("button");
        cp.className = "ghostbtn";
        cp.textContent = "\u{1F4CB} Copy pack summary";
        cp.onclick = async () => {
          try {
            await navigator.clipboard.writeText(
              v.output || ""
            );
            cp.textContent = "\u2713 Copied";
            setTimeout(() => {
              cp.textContent = "\u{1F4CB} Copy pack summary";
            }, 1200);
          } catch (e2) {
            alert("Clipboard was not available here.");
          }
        };
        if (!v.error) box.appendChild(cp);
        const pre = document.createElement("pre");
        pre.textContent = v.error || (v.output || "(empty pack summary)");
        box.appendChild(pre);
      } catch (e) {
        box.textContent = "Could not reach the server.";
      }
    };
    row.appendChild(vb);
    box.appendChild(row);
  }
}
async function openReplayPanel() {
  const box = studioPanel("Session replay");
  let d;
  try {
    d = await postJson("/api/eco/replay/list", {});
  } catch (e) {
    box.textContent = "Could not reach the server.";
    return;
  }
  box.textContent = "";
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = (d.sessions || []).length + " recorded agent run(s). Open one to scrub its steps.";
  box.appendChild(head);
  for (const s of d.sessions || []) {
    const row = document.createElement("div");
    row.className = "todorow";
    const label = document.createElement("span");
    label.textContent = (s.saved_at || "") + " - " + String(s.task || "").slice(0, 60) + " (" + s.steps + " steps" + /* Cycle 3 I18: the run's wall-clock, when the
       record carries it (older runs do not). */
    (typeof s.elapsed_s === "number" ? ", took " + (s.elapsed_s < 60 ? s.elapsed_s + "s" : Math.floor(s.elapsed_s / 60) + "m " + s.elapsed_s % 60 + "s") : "") + ")";
    row.appendChild(label);
    const rerun = document.createElement("button");
    rerun.className = "ghostbtn";
    rerun.textContent = "Re-run";
    rerun.title = "Put this task back in the chat box with Agent mode on - you tap Send";
    rerun.onclick = () => {
      $("todoPanel").classList.add("hidden");
      const ta = $("chatText");
      if (ta) ta.value = s.task || "";
      const tg = $("agentToggle");
      if (tg) tg.checked = true;
      if (ta) ta.focus();
    };
    row.appendChild(rerun);
    const cpRun = document.createElement("button");
    cpRun.className = "ghostbtn";
    cpRun.textContent = "\u{1F4CB} Copy";
    cpRun.onclick = async () => {
      try {
        await navigator.clipboard.writeText(
          label.textContent
        );
        cpRun.textContent = "\u2713";
        setTimeout(() => {
          cpRun.textContent = "\u{1F4CB} Copy";
        }, 1200);
      } catch (e) {
        alert("Clipboard was not available here.");
      }
    };
    row.appendChild(cpRun);
    const exp = document.createElement("button");
    exp.className = "ghostbtn";
    exp.textContent = "Export .md";
    exp.onclick = async () => {
      let rec;
      try {
        rec = await postJson(
          "/api/eco/replay/get",
          { id: s.id }
        );
      } catch (e) {
        return;
      }
      if (rec.error) return;
      const lines = [
        "# Agent run transcript",
        "",
        "Task: " + (rec.task || ""),
        "",
        "Saved: " + (rec.saved_at || ""),
        ""
      ];
      for (const e of rec.trail || [])
        lines.push("- Step " + e.step + " - " + String(e.type).toUpperCase() + " - " + e.target);
      const blob = new Blob(
        [lines.join("\n") + "\n"],
        { type: "text/markdown" }
      );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "agent-run-" + String(s.id || "trail").slice(0, 12) + ".md";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
    };
    row.appendChild(exp);
    const open = document.createElement("button");
    open.className = "ghostbtn";
    open.textContent = "Open";
    open.onclick = async () => {
      let rec;
      try {
        rec = await postJson(
          "/api/eco/replay/get",
          { id: s.id }
        );
      } catch (e) {
        box.textContent = "Could not reach the server.";
        return;
      }
      if (rec.error) {
        box.textContent = rec.error;
        return;
      }
      box.textContent = "";
      const t = document.createElement("div");
      t.textContent = "Task: " + rec.task;
      box.appendChild(t);
      const detail = document.createElement("div");
      detail.className = "dim";
      const show = (i) => {
        const e = (rec.trail || [])[i];
        detail.textContent = e ? "Step " + e.step + " - " + String(e.type).toUpperCase() + " - " + e.target : "";
      };
      const slider = document.createElement("input");
      slider.type = "range";
      slider.min = "0";
      slider.max = String(
        Math.max(0, (rec.trail || []).length - 1)
      );
      slider.value = "0";
      slider.oninput = () => show(Number(slider.value));
      box.appendChild(slider);
      box.appendChild(detail);
      show(0);
      for (const [i, e] of (rec.trail || []).entries()) {
        const r2 = document.createElement("div");
        r2.className = "todorow";
        r2.textContent = e.step + ". " + String(e.type).toUpperCase() + " - " + e.target;
        r2.onclick = () => {
          slider.value = String(i);
          show(i);
        };
        box.appendChild(r2);
      }
    };
    row.appendChild(open);
    box.appendChild(row);
  }
}
for (const [id, fn] of [
  ["toolRecipes", openRecipesPanel],
  ["toolLeads", openLeadsPanel],
  ["toolQuote", openQuotePanel],
  ["toolReplay", openReplayPanel]
]) {
  const b = $(id);
  if (b) b.onclick = () => {
    hideTools();
    fn();
  };
}
async function queueBadgeTick() {
  const b = $("toolApprove");
  if (!b || document.visibilityState !== "visible")
    return;
  try {
    const d = await (await fetch("/api/approve/list")).json();
    const n = (d.items || []).length;
    b.textContent = n ? "Approve queue (" + n + ")" : "Approve queue";
  } catch (e) {
  }
}
setInterval(queueBadgeTick, 2e4);
var termSliceBtn = $("termSlice");
if (termSliceBtn)
  termSliceBtn.onclick = async () => {
    const text = $("termOut").textContent || "";
    termSliceBtn.disabled = true;
    try {
      const d = await postJson("/api/eco/slicelog", { text });
      if (d.error) {
        alert(d.error);
        return;
      }
      $("termOut").textContent = d.output || "(no output)";
    } catch (e) {
      alert("The slice failed to reach the server.");
    }
    termSliceBtn.disabled = false;
  };
var termRunFileBtn = $("termRunFile");
if (termRunFileBtn)
  termRunFileBtn.onclick = async () => {
    if (!currentFile) {
      alert("Open a file first.");
      return;
    }
    const text = view.state.doc.toString();
    if (text.length > 2e4) {
      alert("That file is over 20,000 characters - run it in pieces instead.");
      return;
    }
    termRunFileBtn.disabled = true;
    try {
      const d = await postJson("/api/repl", { input: text });
      const out = $("termOut");
      out.textContent += d.output || "";
      out.scrollTop = out.scrollHeight;
    } catch (e) {
      alert("The REPL run failed to reach the server.");
    }
    termRunFileBtn.disabled = false;
  };
var termCopyBtn = $("termCopy");
if (termCopyBtn)
  termCopyBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(
        $("termOut").textContent || ""
      );
      termCopyBtn.textContent = "\u2713 Copied";
      setTimeout(() => {
        termCopyBtn.textContent = "\u{1F4CB} Copy";
      }, 1200);
    } catch (e) {
      alert("Clipboard was not available here.");
    }
  };
var termClearBtn = $("termClear");
if (termClearBtn)
  termClearBtn.onclick = () => {
    $("termOut").textContent = "";
  };
var termAskBtn = $("termAsk");
if (termAskBtn)
  termAskBtn.onclick = () => askGhostWith(
    /* Cycle 2 I19: the REPL shares this pane (and these
       buttons, from I9); name the output for the mode. */
    termMode === "repl" ? "Explain this REPL output and what to do about it:" : "Explain this terminal output and what to do about it:",
    $("termOut").textContent
  );
var _openMcpPanelC2 = openMcpPanel;
openMcpPanel = async function() {
  await _openMcpPanelC2();
  try {
    const d = await postJson("/api/mcp/sessions", {});
    if (!d.sessions || !d.sessions.length) return;
    const note = document.createElement("div");
    note.className = "dim";
    note.textContent = "Live sessions: " + d.sessions.map(
      (s) => s.server + " (" + s.calls + " calls" + (s.age_s != null ? ", " + Math.round(s.age_s / 60) + "m old, idle " + Math.round((s.idle_s || 0) / 60) + "m" : "") + ")"
    ).join(", ");
    todoResults.appendChild(note);
    for (const s of d.sessions) {
      const row = document.createElement("div");
      row.className = "todorow";
      const lab = document.createElement("span");
      lab.textContent = s.server + " session";
      row.appendChild(lab);
      const rb = document.createElement("button");
      rb.className = "ghostbtn";
      rb.textContent = "Restart";
      rb.onclick = async () => {
        rb.disabled = true;
        try {
          await postJson(
            "/api/mcp/restart",
            { server: s.server }
          );
        } catch (e) {
        }
        openMcpPanel();
      };
      row.appendChild(rb);
      todoResults.appendChild(row);
    }
  } catch (e) {
  }
};
async function annotateEcoStates() {
  let d;
  try {
    d = await postJson("/api/eco/board", {});
  } catch (e) {
    return;
  }
  const proj = (d.projects || [])[0];
  if (!proj) return;
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const s of proj.sections || []) {
    const chip = $("ecoState-" + norm(s.tool));
    if (!chip) continue;
    const state = s.state === "ok" ? "board: verified" : s.state === "absent" ? "board: no report" : "board: attention";
    if (!chip.textContent.includes("board:"))
      chip.textContent += " \xB7 " + state;
  }
}
var lastVerify = null;
var settingsBtnEl = $("settingsBtn");
if (settingsBtnEl)
  settingsBtnEl.addEventListener("click", async () => {
    const el = $("setEcoInfo");
    if (!el) return;
    try {
      const d = await (await fetch("/api/eco/info")).json();
      el.textContent = "generation " + d.generation + " \xB7 " + d.tools + " tools \xB7 " + Math.round((d.bytes || 0) / 1024) + " KB of code";
    } catch (e) {
      el.textContent = "unavailable";
    }
  });
async function refreshMcpInfo() {
  const el = $("setMcpInfo");
  if (!el) return;
  try {
    const d = await postJson("/api/mcp/sessions", {});
    const ss = d && d.sessions || [];
    el.textContent = ss.length ? ss.map((s) => s.server + " (" + s.calls + " call" + (s.calls === 1 ? "" : "s") + (s.idle_s != null ? ", idle " + Math.round(s.idle_s / 60) + "m" : "") + ")").join(", ") : "none live";
  } catch (e) {
    el.textContent = "unavailable";
  }
}
var setMcpRestartBtn = $("setMcpRestart");
if (setMcpRestartBtn)
  setMcpRestartBtn.onclick = async () => {
    setMcpRestartBtn.disabled = true;
    try {
      await postJson("/api/mcp/restart", {});
    } catch (e) {
    }
    await refreshMcpInfo();
    setMcpRestartBtn.disabled = false;
  };
if (settingsBtnEl)
  settingsBtnEl.addEventListener("click", refreshMcpInfo);
async function refreshPairInfo() {
  const el = $("setPairInfo");
  if (!el) return;
  try {
    const d = await (await fetch("/api/pair/devices")).json();
    const devs = d && d.devices || [];
    el.textContent = devs.length ? devs.map((x) => x.role + " until " + new Date(x.expires * 1e3).toLocaleTimeString()).join(", ") : "none paired";
  } catch (e) {
    el.textContent = "unavailable";
  }
}
if (settingsBtnEl)
  settingsBtnEl.addEventListener("click", refreshPairInfo);
async function refreshAbout() {
  const el = $("setAbout");
  if (!el) return;
  try {
    const d = await (await fetch("/api/health")).json();
    el.textContent = "GhostIDE " + (d.version || "?") + " \xB7 workspace " + (d.workspace || "?") + " \xB7 model " + (d.model || "?") + (d.modelName ? " (" + d.modelName + ")" : "");
    try {
      const fl = await (await fetch("/api/files")).json();
      const n = (fl.files || []).filter((f) => f.type === "file").length;
      el.textContent += " \xB7 " + n + " file(s)";
    } catch (e) {
    }
  } catch (e) {
    el.textContent = "unavailable";
  }
}
if (settingsBtnEl)
  settingsBtnEl.addEventListener("click", refreshAbout);
async function pollHealthDot() {
  const dot2 = $("healthDot");
  if (!dot2) return;
  if (document.hidden) return;
  try {
    const d = await (await fetch("/api/health")).json();
    dot2.style.color = "#4caf7d";
    dot2.title = "Server up: GhostIDE " + (d.version || "?") + " \xB7 " + (d.workspace || "");
  } catch (e) {
    dot2.style.color = "#e5534b";
    dot2.title = "Server unreachable - panels will fail until it is back.";
  }
}
setInterval(pollHealthDot, 6e4);
pollHealthDot();
var healthDotEl = $("healthDot");
if (healthDotEl)
  healthDotEl.onclick = () => {
    const sb = $("settingsBtn");
    if (sb) sb.click();
  };
var copySettingsBtn = $("setCopySettings");
if (copySettingsBtn)
  copySettingsBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(settings, null, 1)
      );
      copySettingsBtn.textContent = "\u2713 Copied";
      setTimeout(() => {
        copySettingsBtn.textContent = "Copy settings";
      }, 1200);
    } catch (e) {
      alert("Clipboard was not available here.");
    }
  };
var clearHistBtn = $("setClearHist");
if (clearHistBtn)
  clearHistBtn.onclick = () => {
    if (!confirm("Clear the on-device histories? Eco runs, verify runs, terminal history and recent files. Settings and chats stay."))
      return;
    const keys = [
      "ghostide.ecoRuns",
      "ghostide.verifyHistory",
      "ghostide.termHistory",
      "ghostide-recent-files"
    ];
    try {
      termHistory.length = 0;
    } catch (e) {
    }
    let n = 0;
    for (const k of keys) {
      try {
        if (localStorage.getItem(k) !== null) n++;
        localStorage.removeItem(k);
      } catch (e) {
      }
    }
    clearHistBtn.textContent = "\u2713 Cleared " + n + " store(s)";
    setTimeout(() => {
      clearHistBtn.textContent = "Clear on-device histories";
    }, 1500);
  };
var whatsNewBtn = $("setWhatsNew");
if (whatsNewBtn)
  whatsNewBtn.onclick = async () => {
    const box = studioPanel("What's new");
    let d;
    try {
      d = await (await fetch("changelog.json")).json();
    } catch (e) {
      box.textContent = "The bundled changelog could not be read on this build.";
      return;
    }
    box.textContent = "";
    const renderEntries = (list) => {
      box.textContent = "";
      for (const en of list) {
        const row = document.createElement("div");
        row.className = "todorow";
        const lab = document.createElement("span");
        lab.textContent = "v" + en.version + " (" + en.date + ") - " + en.goal + "\n" + en.summary;
        row.appendChild(lab);
        box.appendChild(row);
      }
    };
    const all = d.entries || [];
    renderEntries(all.slice(0, 6));
    if (all.length > 6) {
      const more = document.createElement("button");
      more.className = "ghostbtn";
      more.textContent = "Show all " + all.length + " entries";
      more.onclick = () => {
        renderEntries(all);
      };
      box.appendChild(more);
    }
    if (!box.children.length)
      box.textContent = "No changelog entries bundled.";
  };
var runFixBtn = $("runFix");
if (runFixBtn)
  runFixBtn.onclick = () => {
    if (!lastVerify) {
      alert("Run Verify first (Tools > Verify pipeline) - the draft is built from its gaps.");
      return;
    }
    const problems = lastVerify.checks && lastVerify.checks.problems || [];
    const tests = lastVerify.tests || {};
    const lines = problems.slice(0, 20).map(
      (p) => "- " + (typeof p === "string" ? p : JSON.stringify(p))
    );
    if (tests.failed)
      lines.push("- Tests: " + tests.passed + "/" + tests.total + " passed - fix the failures");
    const task = "Fix the gaps from the last Verify run (evidence level " + (lastVerify.evidence ? lastVerify.evidence.level : "?") + "):\n" + (lines.length ? lines.join("\n") : "- (verify reported no itemized problems; read its report and fix what it flags)") + "\nWork through them one at a time, then VERIFY.";
    const ta = $("chatText");
    if (ta) ta.value = task;
    const tg = $("agentToggle");
    if (tg) tg.checked = true;
    if (ta) ta.focus();
  };
function noteEcoRun(tool, ok) {
  try {
    const key = "ghostide.ecoRuns";
    const runs = JSON.parse(localStorage.getItem(key) || "[]");
    runs.unshift({
      tool,
      ok: !!ok,
      at: Date.now()
    });
    localStorage.setItem(
      key,
      JSON.stringify(runs.slice(0, 8))
    );
  } catch (e) {
  }
}
async function openEco() {
  hideTools();
  $("todoTitle").textContent = "Ecosystem tools";
  $("todoResults").textContent = "Loading the catalog\u2026";
  $("todoPanel").classList.remove("hidden");
  let r;
  try {
    r = await (await fetch("/api/eco/tools")).json();
  } catch (e) {
    $("todoResults").textContent = "Could not load the catalog.";
    return;
  }
  const tools = r.tools || [];
  $("todoResults").textContent = "";
  const ecoHead = document.createElement("div");
  ecoHead.className = "dim";
  ecoHead.textContent = tools.length + " tools in the catalog. Ready tools run here against this workspace.";
  $("todoResults").appendChild(ecoHead);
  fetch("/api/eco/info").then((r2) => r2.json()).then((d) => {
    if (d && d.generation)
      ecoHead.textContent += " Bundle generation " + d.generation + ".";
  }).catch(() => {
  });
  const ecoCopyRow = document.createElement("div");
  ecoCopyRow.className = "todorow";
  const ecoCopy = document.createElement("button");
  ecoCopy.className = "ghostbtn";
  ecoCopy.textContent = "\u{1F4CB} Copy catalog summary";
  ecoCopy.onclick = async () => {
    const lines = tools.map((t) => t.id + " - " + t.name + " (" + t.state + ")");
    try {
      await navigator.clipboard.writeText(
        tools.length + " ecosystem tools:\n" + lines.join("\n")
      );
      ecoCopy.textContent = "\u2713 Copied";
      setTimeout(() => {
        ecoCopy.textContent = "\u{1F4CB} Copy catalog summary";
      }, 1200);
    } catch (e) {
      alert("Clipboard was not available here.");
    }
  };
  ecoCopyRow.appendChild(ecoCopy);
  $("todoResults").appendChild(ecoCopyRow);
  try {
    const runs = JSON.parse(localStorage.getItem(
      "ghostide.ecoRuns"
    ) || "[]");
    if (runs.length) {
      const rh = document.createElement("div");
      rh.className = "dim";
      rh.textContent = "Recent runs: " + runs.map((r2) => r2.tool + (r2.ok ? "" : " (failed)")).join(", ");
      const clr = document.createElement("button");
      clr.className = "ghostbtn";
      clr.textContent = "Clear";
      clr.onclick = () => {
        try {
          localStorage.removeItem("ghostide.ecoRuns");
        } catch (e) {
        }
        rh.textContent = "Recent runs cleared.";
      };
      rh.appendChild(document.createTextNode(" "));
      rh.appendChild(clr);
      $("todoResults").appendChild(rh);
    }
  } catch (e) {
  }
  const ecoSearch = document.createElement("input");
  ecoSearch.type = "search";
  ecoSearch.placeholder = "Filter tools\u2026";
  ecoSearch.style.width = "100%";
  ecoSearch.oninput = () => {
    const q = ecoSearch.value.toLowerCase();
    for (const row of $("todoResults").querySelectorAll(".todorow[data-tool]"))
      row.style.display = row.dataset.tool.includes(q) ? "" : "none";
  };
  $("todoResults").appendChild(ecoSearch);
  for (const t of tools) {
    const row = document.createElement("div");
    row.className = "todorow";
    row.dataset.tool = (t.name + " " + (t.blurb || "")).toLowerCase();
    const label = document.createElement("span");
    label.textContent = t.name + " \u2014 " + t.blurb;
    row.appendChild(label);
    const chip = document.createElement("span");
    chip.className = "symkind";
    chip.id = "ecoState-" + t.id;
    chip.textContent = t.state === "ready" ? "ready" : t.state === "bundled" ? "on-device" + (t.tests ? " \xB7 " + t.tests + " tests" : "") : t.state === "native" ? "built in" : t.state === "absent" ? "not found" : t.goal;
    row.appendChild(chip);
    if (t.runnable) {
      const b = document.createElement("button");
      b.className = "ghostbtn";
      b.textContent = "Run";
      b.onclick = async () => {
        b.disabled = true;
        b.textContent = "Running\u2026";
        try {
          const rr = await (await fetch("/api/eco/run", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tool: t.id })
          })).json();
          noteEcoRun(t.name, !rr.error);
          $("todoResults").textContent = rr.error || t.name + " report:\n\n" + (rr.output || "(no output)");
        } catch (e) {
          $("todoResults").textContent = "The run failed to reach the server.";
        }
        b.disabled = false;
        b.textContent = "Run";
      };
      row.appendChild(b);
    }
    const tr = ECO_TOOLRUN[t.id];
    if (tr) {
      const b = document.createElement("button");
      b.className = "ghostbtn";
      b.textContent = "Run";
      b.onclick = async () => {
        let path = "";
        if (tr.path) {
          path = prompt(t.name + " - " + (tr.hint || "file") + " (workspace path):", currentFile || "");
          if (!path) return;
        }
        b.disabled = true;
        b.textContent = "Running\u2026";
        try {
          const rr = await postJson(
            "/api/eco/toolrun",
            { tool: t.id, path }
          );
          noteEcoRun(t.name, !rr.error);
          $("todoResults").textContent = rr.error || t.name + " report:\n\n" + (rr.output || "(no output)");
        } catch (e) {
          $("todoResults").textContent = "The run failed to reach the server.";
        }
        b.disabled = false;
        b.textContent = "Run";
      };
      row.appendChild(b);
    }
    $("todoResults").appendChild(row);
  }
  annotateEcoStates();
}
var I18N = {
  brandTag: { en: "offline AI editor", es: "editor de IA sin conexi\xF3n" },
  saveBtn: { en: "Save", es: "Guardar" },
  startModelBtn: { en: "Start model", es: "Iniciar modelo" },
  runBtn: { en: "\u25B6 Run", es: "\u25B6 Ejecutar" },
  splitBtn: { en: "\u25EB Split", es: "\u25EB Dividir" },
  filesHeadTxt: { en: "FILES", es: "ARCHIVOS" },
  gitHeadTxt: { en: "GIT", es: "GIT" },
  chatHeadTxt: { en: "GHOST CHAT", es: "CHAT DE GHOST" },
  toolsTitle: { en: "\u{1F9F0} Tools", es: "\u{1F9F0} Herramientas" },
  findTitle: { en: "Find in project", es: "Buscar en el proyecto" },
  newFileBtn: { en: "+ New", es: "+ Nuevo" },
  mentionBtn: { en: "@ File", es: "@ Archivo" },
  clearChatBtn: { en: "Clear chat", es: "Borrar chat" },
  regenBtn: { en: "\u21BB Regenerate", es: "\u21BB Regenerar" },
  copyLastBtn: { en: "\u29C9 Copy last answer", es: "\u29C9 Copiar \xFAltima respuesta" },
  exportChatBtn: { en: "\u2B07 Export chat", es: "\u2B07 Exportar chat" },
  continueBtn: { en: "\u23E9 Continue", es: "\u23E9 Continuar" },
  primeBtn: { en: "\u{1F9ED} Prime this project", es: "\u{1F9ED} Preparar este proyecto" },
  handoffBtn: { en: "\u{1F4E6} Draft handoff", es: "\u{1F4E6} Borrador de traspaso" },
  recallBtn: { en: "\u{1F4DA} Recall memory", es: "\u{1F4DA} Recuperar memoria" },
  findGo: { en: "Find", es: "Buscar" },
  findSemantic: { en: "\u{1F9E0} Meaning", es: "\u{1F9E0} Significado" },
  findIndexed: { en: "\u{1F50E} Indexed", es: "\u{1F50E} Indexado" },
  findNeural: { en: "\u2726 Neural", es: "\u2726 Neuronal" },
  findReplace: { en: "Replace all", es: "Reemplazar todo" },
  findClose: { en: "Close", es: "Cerrar" },
  settingsClose: { en: "Close", es: "Cerrar" },
  toolPreview: { en: "Preview", es: "Vista previa" },
  toolCheck: { en: "Check syntax", es: "Revisar sintaxis" },
  toolDup: { en: "Duplicate file", es: "Duplicar archivo" },
  toolSnippets: { en: "Snippets", es: "Fragmentos" },
  toolFindFile: { en: "Find in file", es: "Buscar en el archivo" },
  toolFold: { en: "Fold all", es: "Plegar todo" },
  toolUnfold: { en: "Unfold all", es: "Desplegar todo" },
  toolDef: { en: "Go to definition", es: "Ir a la definici\xF3n" },
  toolRefs: { en: "Find all references", es: "Buscar referencias" },
  toolExtractFn: { en: "Extract function\u2026", es: "Extraer funci\xF3n\u2026" },
  toolExtractVar: { en: "Extract variable\u2026", es: "Extraer variable\u2026" },
  toolInline: { en: "Inline variable", es: "Incrustar variable" },
  toolRename: { en: "Rename symbol\u2026", es: "Renombrar s\xEDmbolo\u2026" },
  toolSort: { en: "Sort lines", es: "Ordenar l\xEDneas" },
  toolDedupe: { en: "Remove duplicate lines", es: "Quitar l\xEDneas duplicadas" },
  toolTrim: { en: "Trim trailing spaces", es: "Quitar espacios finales" },
  toolCase: { en: "Toggle case (selection)", es: "Cambiar may\xFAsculas (selecci\xF3n)" },
  toolRegen: { en: "Regenerate answer", es: "Regenerar respuesta" },
  toolExportChat: { en: "Export chat as file", es: "Exportar chat como archivo" },
  toolQuick: { en: "Quick open (Ctrl+K)", es: "Apertura r\xE1pida (Ctrl+K)" },
  toolPalette: { en: "Command palette (Ctrl+Shift+P)", es: "Paleta de comandos (Ctrl+Shift+P)" },
  toolOutline: { en: "Outline", es: "Esquema" },
  toolSymbols: { en: "Go to symbol (Ctrl+Shift+O)", es: "Ir al s\xEDmbolo (Ctrl+Shift+O)" },
  toolBookmarks: { en: "Bookmarks", es: "Marcadores" },
  toolGoto: { en: "Go to line", es: "Ir a la l\xEDnea" },
  toolTodos: { en: "TODO / FIXME scan", es: "Escanear TODO / FIXME" },
  toolStats: { en: "Project stats", es: "Estad\xEDsticas del proyecto" },
  toolSlice: { en: "Save slice as file", es: "Guardar recorte como archivo" },
  toolHistory: { en: "Local history", es: "Historial local" },
  toolRepoMap: { en: "Repo map", es: "Mapa del repositorio" },
  toolTests: { en: "Test runner", es: "Ejecutar pruebas" },
  toolDebug: { en: "Debug this file", es: "Depurar este archivo" },
  toolFix: { en: "Fix my tests (AI)", es: "Reparar mis pruebas (IA)" },
  toolTemplates: { en: "New project from template", es: "Nuevo proyecto desde plantilla" },
  toolPair: { en: "Pair mode", es: "Modo en pareja" },
  toolSync: { en: "LAN sync", es: "Sincronizaci\xF3n LAN" },
  toolDepHealth: { en: "Dependency health", es: "Salud de dependencias" },
  toolBackup: { en: "Encrypted backup", es: "Copia de seguridad cifrada" },
  toolApi: { en: "API client", es: "Cliente API" },
  toolDocs: { en: "Export docs site", es: "Exportar sitio de documentaci\xF3n" },
  toolAssets: { en: "Asset browser", es: "Explorador de recursos" },
  toolContext: { en: "Context lab", es: "Laboratorio de contexto" },
  toolRefdocs: { en: "Reference docs", es: "Documentaci\xF3n de referencia" },
  toolErrorMem: { en: "Error memory", es: "Memoria de errores" },
  toolMacros: { en: "Macros", es: "Macros" },
  toolVerify: { en: "Verify pipeline", es: "Verificaci\xF3n completa" },
  toolBigscreen: { en: "Big-screen mode", es: "Modo pantalla grande" },
  toolKeys: { en: "Keyboard shortcuts", es: "Atajos de teclado" },
  toolStateExport: { en: "Export app state", es: "Exportar estado de la app" },
  toolStateImport: { en: "Import app state", es: "Importar estado de la app" },
  toolCheckAll: { en: "Check whole project", es: "Revisar todo el proyecto" },
  toolTerminal: { en: "Terminal", es: "Terminal" },
  toolRepl: { en: "Python REPL", es: "REPL de Python" },
  toolZip: { en: "Download workspace (.zip)", es: "Descargar proyecto (.zip)" },
  toolPluginsManage: { en: "Manage plugins\u2026", es: "Gestionar plugins\u2026" },
  toolRegistry: { en: "Registry", es: "Registro" },
  toolClassroom: { en: "Classroom view", es: "Vista de aula" },
  toolTour: { en: "Take the tour", es: "Hacer el recorrido" },
  toolChangelog: { en: "What's new", es: "Novedades" },
  chatOptsBtn: { en: "\u2699 Chat options", es: "\u2699 Opciones del chat" },
  handRun: { en: "\u25B6 Run", es: "\u25B6 Ejecutar" },
  handSave: { en: "Save", es: "Guardar" },
  handSend: { en: "Send", es: "Enviar" }
};
var I18N_PH = {
  chatText: { en: "Ask about your code\u2026 (Enter to send, Shift+Enter for newline)", es: "Pregunta sobre tu c\xF3digo\u2026 (Enter para enviar, May\xFAs+Enter para una l\xEDnea nueva)" },
  quickInput: { en: "Open file by name\u2026 (Enter opens, Esc closes)", es: "Abrir archivo por nombre\u2026 (Enter abre, Esc cierra)" },
  findQuery: { en: "Search for\u2026", es: "Buscar\u2026" },
  findReplacement: { en: "Replace with\u2026 (for Replace all)", es: "Reemplazar con\u2026 (para Reemplazar todo)" }
};
try {
  window.__ghostI18n = { I18N, I18N_PH };
} catch (e) {
}
function applyLang() {
  const lang = settings.lang === "es" ? "es" : "en";
  document.documentElement.lang = lang;
  for (const id of Object.keys(I18N)) {
    const el = document.getElementById(id);
    if (el) el.textContent = I18N[id][lang];
  }
  for (const id of Object.keys(I18N_PH)) {
    const el = document.getElementById(id);
    if (el) el.placeholder = I18N_PH[id][lang];
  }
}
function applyAccess() {
  document.body.classList.toggle(
    "text-lg",
    settings.textSize === "large"
  );
  document.body.classList.toggle(
    "text-xl",
    settings.textSize === "xl"
  );
  document.body.classList.toggle("onehand", !!settings.oneHand);
  $("handBar").classList.toggle("hidden", !settings.oneHand);
}
$("setLang").value = settings.lang;
$("setLang").onchange = (e) => {
  settings.lang = e.target.value;
  saveSettings();
  applyLang();
};
$("setTextSize").value = settings.textSize;
$("setTextSize").onchange = (e) => {
  settings.textSize = e.target.value;
  saveSettings();
  applyAccess();
};
$("setOneHand").checked = !!settings.oneHand;
$("setOneHand").onchange = (e) => {
  settings.oneHand = e.target.checked;
  saveSettings();
  applyAccess();
};
$("handRun").onclick = () => $("runBtn").click();
$("handSave").onclick = () => $("saveBtn").click();
$("handSend").onclick = () => $("chatSend").click();
$("handFind").onclick = () => $("findBtn").click();
$("handTools").onclick = () => $("toolsBtn").click();
applyLang();
applyAccess();
var SYMBOL_ROW_KEY = "ghostide-symbolrow";
var SYMBOL_SPECIALS = ["Tab", "Undo", "Left", "Right"];
var SYMBOL_DEFAULT_KEYS = [
  "Tab",
  "(",
  ")",
  "{",
  "}",
  "[",
  "]",
  ";",
  ":",
  "=",
  ".",
  ",",
  "/",
  '"',
  "'",
  "Undo",
  "Left",
  "Right"
];
var SYMBOL_LABELS = {
  Tab: "Tab",
  Undo: "\u21A9",
  Left: "\u2190",
  Right: "\u2192"
};
var SYMBOL_ARIA = {
  Tab: "Tab",
  Undo: "Undo",
  Left: "Cursor left",
  Right: "Cursor right"
};
function symbolRowCleanKeys(arr) {
  if (!Array.isArray(arr)) return null;
  const keys = arr.filter((k) => typeof k === "string" && k.length >= 1 && k.length <= 12);
  return keys.length ? keys : null;
}
function symbolRowConfig() {
  let cfg = {};
  try {
    cfg = JSON.parse(
      localStorage.getItem(SYMBOL_ROW_KEY) || "{}"
    ) || {};
  } catch (e) {
    cfg = {};
  }
  return {
    enabled: cfg.enabled !== false,
    keys: symbolRowCleanKeys(cfg.keys) || SYMBOL_DEFAULT_KEYS.slice()
  };
}
function saveSymbolRowConfig(cfg) {
  try {
    localStorage.setItem(SYMBOL_ROW_KEY, JSON.stringify({
      enabled: !!cfg.enabled,
      keys: symbolRowCleanKeys(cfg.keys) || SYMBOL_DEFAULT_KEYS.slice()
    }));
  } catch (e) {
  }
}
function symbolRowParseField(text) {
  return symbolRowCleanKeys(
    String(text || "").split(/\s+/).filter(Boolean)
  );
}
function symbolRowInsert(v, key) {
  if (!v || typeof key !== "string" || !key) return false;
  if (key === "Tab") return insertTab(v);
  if (key === "Undo") return undo(v);
  if (key === "Left") return cursorCharLeft(v);
  if (key === "Right") return cursorCharRight(v);
  if (key.length === 1) {
    const tr = insertBracket(v.state, key);
    if (tr) {
      v.dispatch(tr);
      return true;
    }
  }
  v.dispatch(v.state.replaceSelection(key));
  return true;
}
try {
  window.__ghostSymbolRow = {
    SYMBOL_ROW_KEY,
    SYMBOL_SPECIALS,
    SYMBOL_DEFAULT_KEYS,
    symbolRowConfig,
    saveSymbolRowConfig,
    symbolRowParseField,
    symbolRowInsert
  };
} catch (e) {
}
function renderSymbolRow() {
  const row = $("symbolRow");
  if (!row) return;
  while (row.firstChild) row.removeChild(row.firstChild);
  for (const key of symbolRowConfig().keys) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "symKey";
    b.tabIndex = -1;
    b.dataset.key = key;
    b.textContent = SYMBOL_LABELS[key] || key;
    b.setAttribute("aria-label", SYMBOL_ARIA[key] || key);
    b.title = SYMBOL_ARIA[key] || "Insert " + key;
    row.appendChild(b);
  }
  updateSymbolRow();
}
function updateSymbolRow() {
  const row = $("symbolRow");
  if (!row) return;
  row.classList.toggle(
    "hidden",
    !(symbolRowConfig().enabled && view.hasFocus)
  );
}
function initSymbolRow() {
  const row = $("symbolRow");
  if (!row) return;
  row.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("[data-key]");
    if (!b) return;
    e.preventDefault();
    symbolRowInsert(view, b.dataset.key);
    view.focus();
  });
  row.addEventListener("mousedown", (e) => {
    if (e.target.closest("[data-key]")) e.preventDefault();
  });
  view.dom.addEventListener("focusin", updateSymbolRow);
  view.dom.addEventListener("focusout", () => setTimeout(updateSymbolRow, 0));
  const tgl = $("setSymbolRow");
  if (tgl) {
    tgl.checked = symbolRowConfig().enabled;
    tgl.onchange = (e) => {
      const cfg = symbolRowConfig();
      cfg.enabled = e.target.checked;
      saveSymbolRowConfig(cfg);
      updateSymbolRow();
    };
  }
  const fld = $("setSymbolKeys");
  if (fld) {
    fld.value = symbolRowConfig().keys.join(" ");
    fld.onchange = (e) => {
      const keys = symbolRowParseField(e.target.value);
      const cfg = symbolRowConfig();
      if (keys) {
        cfg.keys = keys;
        saveSymbolRowConfig(cfg);
      }
      e.target.value = symbolRowConfig().keys.join(" ");
      renderSymbolRow();
    };
  }
  const rst = $("setSymbolKeysReset");
  if (rst) rst.onclick = () => {
    const cfg = symbolRowConfig();
    cfg.keys = SYMBOL_DEFAULT_KEYS.slice();
    saveSymbolRowConfig(cfg);
    if (fld) fld.value = cfg.keys.join(" ");
    renderSymbolRow();
  };
  renderSymbolRow();
}
initSymbolRow();
var APK_UPDATE_KEY = "ghostide-apkupdate";
var APK_UPDATE_URL_KEY = "ghostide-apkupdate-url";
var APK_UPDATE_MANIFEST_URL = "https://downloads.ghostdeveloperstudio.com/ghostide/android-latest.json";
var APK_UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1e3;
function apkUpdateOnAndroid() {
  try {
    return typeof window !== "undefined" && !!window.GhostNative;
  } catch (e) {
    return false;
  }
}
function apkUpdateManifestUrl() {
  try {
    const o = localStorage.getItem(APK_UPDATE_URL_KEY);
    if (o && /^https?:\/\//i.test(o)) return o;
  } catch (e) {
  }
  return APK_UPDATE_MANIFEST_URL;
}
function apkUpdateState() {
  let st = {};
  try {
    st = JSON.parse(
      localStorage.getItem(APK_UPDATE_KEY) || "{}"
    ) || {};
  } catch (e) {
    st = {};
  }
  return {
    lastCheck: typeof st.lastCheck === "number" ? st.lastCheck : 0,
    snoozedCode: typeof st.snoozedCode === "number" ? st.snoozedCode : 0
  };
}
function saveApkUpdateState(st) {
  try {
    localStorage.setItem(APK_UPDATE_KEY, JSON.stringify({
      lastCheck: st.lastCheck || 0,
      snoozedCode: st.snoozedCode || 0
    }));
  } catch (e) {
  }
}
function apkUpdateEvaluate(manifest, currentCode) {
  if (!manifest || typeof manifest !== "object")
    return null;
  const code = manifest.versionCode;
  if (typeof code !== "number" || !isFinite(code))
    return null;
  if (typeof currentCode !== "number" || !(currentCode > 0)) return null;
  if (code <= currentCode) return null;
  if (!manifest.version || !manifest.apkUrl || !/^https:\/\//i.test(String(manifest.apkUrl)))
    return null;
  const sha = typeof manifest.sha256 === "string" && /^[0-9a-f]{64}$/i.test(manifest.sha256) ? manifest.sha256.toLowerCase() : "";
  const size = typeof manifest.sizeBytes === "number" && isFinite(manifest.sizeBytes) && manifest.sizeBytes > 0 ? Math.floor(manifest.sizeBytes) : 0;
  return {
    version: String(manifest.version),
    versionCode: code,
    apkUrl: String(manifest.apkUrl),
    sha256: sha,
    sizeBytes: size,
    notesUrl: typeof manifest.notesUrl === "string" ? manifest.notesUrl : ""
  };
}
function apkUpdateInAppAvailable(notice, bridge) {
  return !!notice && !!notice.sha256 && notice.sizeBytes > 0 && !!bridge && typeof bridge.updateDownloadStart === "function" && typeof bridge.updateDownloadStatus === "function" && typeof bridge.updateInstall === "function";
}
function apkUpdateStatusView(status) {
  const s = status && typeof status === "object" ? status : {};
  const state = typeof s.state === "string" ? s.state : "idle";
  if (state === "running")
    return {
      phase: "downloading",
      installOffered: false,
      percent: typeof s.percent === "number" ? s.percent : -1
    };
  if (state === "verified")
    return {
      phase: "verified",
      installOffered: true,
      version: typeof s.version === "string" ? s.version : "",
      shaShort: typeof s.shaShort === "string" ? s.shaShort : ""
    };
  if (state === "error")
    return {
      phase: "failed",
      installOffered: false,
      error: typeof s.error === "string" && s.error ? s.error : "download failed"
    };
  if (state === "cancelled")
    return { phase: "cancelled", installOffered: false };
  return { phase: "idle", installOffered: false };
}
function apkUpdateManualMessage(res, currentVersion) {
  if (!res || res.error)
    return "Could not reach the update server. Check the connection and try again.";
  if (res.notice)
    return "Update available: GhostIDE v" + res.notice.version + " is ready to download.";
  return "You are up to date (" + currentVersion + ").";
}
async function apkUpdateRun(opts) {
  const o = opts || {};
  const now = typeof o.now === "number" ? o.now : Date.now();
  const st = apkUpdateState();
  if (!o.manual && now - st.lastCheck < APK_UPDATE_INTERVAL_MS)
    return { skipped: true };
  let notice = null, error = null;
  try {
    const r = await o.fetchText(apkUpdateManifestUrl());
    if (!r || r.status !== 200)
      throw new Error("status " + (r && r.status));
    notice = apkUpdateEvaluate(
      JSON.parse(r.text),
      o.currentCode
    );
  } catch (e) {
    error = String(e && e.message || e);
  }
  st.lastCheck = now;
  if (notice && notice.versionCode <= st.snoozedCode)
    notice = null;
  saveApkUpdateState(st);
  return {
    notice,
    error,
    currentVersion: o.currentVersion
  };
}
try {
  window.__ghostApkUpdate = {
    APK_UPDATE_MANIFEST_URL,
    APK_UPDATE_KEY,
    APK_UPDATE_INTERVAL_MS,
    apkUpdateOnAndroid,
    apkUpdateManifestUrl,
    apkUpdateState,
    saveApkUpdateState,
    apkUpdateEvaluate,
    apkUpdateManualMessage,
    apkUpdateRun,
    apkUpdateInAppAvailable,
    apkUpdateStatusView,
    showApkUpdateNotice,
    hideApkUpdateNotice
  };
} catch (e) {
}
var apkUpdateNoticeData = null;
var apkUpdatePollTimer = null;
function apkUpdateBannerButtons(mode) {
  const dl = $("updateDownloadBtn");
  const inst = $("updateInstallBtn");
  const cancel = $("updateCancelBtn");
  if (dl) dl.classList.toggle(
    "hidden",
    mode === "downloading" || mode === "verified"
  );
  if (inst) inst.classList.toggle(
    "hidden",
    mode !== "verified"
  );
  if (cancel) cancel.classList.toggle(
    "hidden",
    mode !== "downloading"
  );
}
function showApkUpdateNotice(notice) {
  const b = $("updateBanner");
  if (!b || !notice) return;
  apkUpdateNoticeData = notice;
  apkUpdateBannerButtons("offer");
  $("updateBannerBody").textContent = "GhostIDE v" + notice.version + " is available. Download fetches it inside the app and verifies it against the update manifest before offering to install.";
  b.classList.remove("hidden");
}
function hideApkUpdateNotice() {
  const b = $("updateBanner");
  if (b) b.classList.add("hidden");
  if (apkUpdatePollTimer) {
    clearInterval(apkUpdatePollTimer);
    apkUpdatePollTimer = null;
  }
}
function apkUpdateOpenExternalFallback(n) {
  try {
    if (window.GhostNative && window.GhostNative.openExternal) {
      window.GhostNative.openExternal(n.apkUrl);
      return;
    }
  } catch (e) {
  }
  try {
    window.open(n.apkUrl, "_blank");
  } catch (e) {
  }
}
function apkUpdatePoll() {
  let status = null;
  try {
    status = JSON.parse(
      window.GhostNative.updateDownloadStatus()
    );
  } catch (e) {
  }
  const view2 = apkUpdateStatusView(status);
  const body = $("updateBannerBody");
  const n = apkUpdateNoticeData;
  if (view2.phase === "downloading") {
    if (body) body.textContent = "Downloading GhostIDE v" + (n ? n.version : "") + (view2.percent >= 0 ? " - " + view2.percent + "%" : "\u2026");
    return;
  }
  clearInterval(apkUpdatePollTimer);
  apkUpdatePollTimer = null;
  if (view2.phase === "verified") {
    apkUpdateBannerButtons("verified");
    if (body) body.textContent = "GhostIDE v" + view2.version + " downloaded and verified (SHA-256 " + view2.shaShort + "\u2026, size and checksum match the update manifest). Install hands it to the Android installer.";
    return;
  }
  if (view2.phase === "cancelled") {
    apkUpdateBannerButtons("offer");
    if (body) body.textContent = "Download cancelled. Download restarts it inside the app, verified against the update manifest.";
    return;
  }
  apkUpdateBannerButtons("failed");
  if (body) body.textContent = "Update download failed: " + (view2.error || "") + " No file was kept. Download retries in the app, or use the browser instead:";
  const bb = $("updateBanner");
  if (bb && n) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Open in browser";
    btn.onclick = () => apkUpdateOpenExternalFallback(n);
    body.appendChild(document.createTextNode(" "));
    body.appendChild(btn);
  }
}
function apkUpdateOpenDownload() {
  const n = apkUpdateNoticeData;
  if (!n || !/^https:\/\//i.test(n.apkUrl)) return;
  let bridge = null;
  try {
    bridge = window.GhostNative || null;
  } catch (e) {
  }
  if (apkUpdateInAppAvailable(n, bridge)) {
    let started = false;
    try {
      started = !!bridge.updateDownloadStart(
        n.apkUrl,
        n.sha256,
        n.sizeBytes,
        n.version
      );
    } catch (e) {
    }
    if (started) {
      apkUpdateBannerButtons("downloading");
      $("updateBannerBody").textContent = "Downloading GhostIDE v" + n.version + "\u2026";
      const b = $("updateBanner");
      if (b) b.classList.remove("hidden");
      clearInterval(apkUpdatePollTimer);
      apkUpdatePollTimer = setInterval(apkUpdatePoll, 700);
      return "inapp";
    }
  }
  apkUpdateOpenExternalFallback(n);
  return "external";
}
function apkUpdateInstallNow() {
  let r = "not-ready";
  try {
    r = window.GhostNative.updateInstall();
  } catch (e) {
  }
  const body = $("updateBannerBody");
  if (r === "need-permission" && body)
    body.textContent = "Android needs GhostIDE allowed to install updates. The system settings screen is open - allow it, come back, and tap Install again. The verified download is kept.";
  else if (r === "not-ready" && body)
    body.textContent = "The verified update is not ready to install. Download it again to re-verify.";
}
async function apkUpdateFetchText(url) {
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), 1e4) : null;
  try {
    const r = await fetch("/api/http", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        method: "GET",
        url,
        headers: { "User-Agent": "GhostIDE-Updater" }
      }),
      signal: ctl ? ctl.signal : void 0
    });
    const d = await r.json();
    if (d.error) throw new Error(d.error);
    return { status: d.status, text: d.body || "" };
  } finally {
    if (t) clearTimeout(t);
  }
}
async function apkUpdateCurrentBuild() {
  const d = await (await fetch("/api/health")).json();
  return {
    code: typeof d.versionCode === "number" ? d.versionCode : 0,
    version: d.version || "?"
  };
}
async function apkUpdateCheckNow(manual) {
  if (!apkUpdateOnAndroid()) return { skipped: true };
  let cur = { code: 0, version: "?" };
  try {
    cur = await apkUpdateCurrentBuild();
  } catch (e) {
  }
  if (!(cur.code > 0))
    return {
      error: "no version code",
      currentVersion: cur.version
    };
  const res = await apkUpdateRun({
    manual: !!manual,
    fetchText: apkUpdateFetchText,
    now: Date.now(),
    currentCode: cur.code,
    currentVersion: cur.version
  });
  if (res.notice) showApkUpdateNotice(res.notice);
  return res;
}
async function apkUpdateManualCheck() {
  const out = $("setUpdateOut");
  if (out) out.textContent = "checking\u2026";
  const res = await apkUpdateCheckNow(true);
  if (!out) return;
  out.textContent = apkUpdateManualMessage(
    res,
    res.currentVersion || "?"
  );
  if (res.notice) {
    out.appendChild(document.createTextNode(" "));
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Download v" + res.notice.version;
    btn.onclick = () => {
      apkUpdateNoticeData = res.notice;
      apkUpdateOpenDownload();
    };
    out.appendChild(btn);
  }
}
var updDlBtn = $("updateDownloadBtn");
if (updDlBtn) updDlBtn.onclick = () => {
  if (apkUpdateOpenDownload() !== "inapp")
    hideApkUpdateNotice();
};
var updInstallBtn = $("updateInstallBtn");
if (updInstallBtn) updInstallBtn.onclick = () => {
  apkUpdateInstallNow();
};
var updCancelBtn = $("updateCancelBtn");
if (updCancelBtn) updCancelBtn.onclick = () => {
  try {
    if (window.GhostNative && window.GhostNative.updateDownloadCancel)
      window.GhostNative.updateDownloadCancel();
  } catch (e) {
  }
};
var updLaterBtn = $("updateLaterBtn");
if (updLaterBtn) updLaterBtn.onclick = () => {
  if (apkUpdateNoticeData) {
    const st = apkUpdateState();
    st.snoozedCode = apkUpdateNoticeData.versionCode;
    saveApkUpdateState(st);
  }
  hideApkUpdateNotice();
};
var updDismissBtn = $("updateDismissBtn");
if (updDismissBtn)
  updDismissBtn.onclick = hideApkUpdateNotice;
setTimeout(() => {
  apkUpdateCheckNow(false);
}, 5e3);
$("setDelay").value = settings.infillDelay;
$("setDelay").onchange = (e) => {
  const n = parseInt(e.target.value, 10);
  if (n >= 300 && n <= 3e3) {
    settings.infillDelay = n;
    saveSettings();
  }
};
$("setAutosave").value = settings.autosave || "off";
$("setAutosave").onchange = (e) => {
  settings.autosave = e.target.value;
  saveSettings();
};
$("setTrim").checked = !!settings.trimOnSave;
$("setTrim").onchange = (e) => {
  settings.trimOnSave = e.target.checked;
  saveSettings();
};
$("setIndent").value = String(settings.indent || 2);
$("setIndent").onchange = (e) => {
  settings.indent = parseInt(e.target.value, 10) || 2;
  saveSettings();
  view.dispatch({ effects: indentComp.reconfigure(indentExt()) });
};
$("setWs").checked = !!settings.whitespace;
$("setWs").onchange = (e) => {
  settings.whitespace = e.target.checked;
  saveSettings();
  view.dispatch({ effects: wsComp.reconfigure(
    isLargeFileSize(view.state.doc.length) ? [] : wsExt()
  ) });
};
function syncChatControls() {
  const style = settings.chatStyle || "balanced";
  const len = settings.chatLength || (settings.shortAnswers ? "short" : "normal");
  $("chatStyle").value = style;
  $("setChatStyle").value = style;
  $("chatLength").value = len;
  $("setChatLen").value = len;
  $("setShort").checked = len === "short";
}
function setAnswerLength(len) {
  settings.chatLength = len;
  settings.shortAnswers = len === "short";
  saveSettings();
  syncChatControls();
}
$("chatStyle").onchange = (e) => {
  settings.chatStyle = e.target.value;
  saveSettings();
  syncChatControls();
};
$("setChatStyle").onchange = $("chatStyle").onchange;
$("chatLength").onchange = (e) => setAnswerLength(e.target.value);
$("setChatLen").onchange = $("chatLength").onchange;
$("setShort").onchange = (e) => setAnswerLength(e.target.checked ? "short" : "normal");
$("setCustomInstr").value = settings.customInstr || "";
$("setCustomInstr").onchange = (e) => {
  settings.customInstr = e.target.value.slice(0, 1e3);
  saveSettings();
};
$("setHistTurns").value = String(settings.historyTurns || 0);
$("setHistTurns").onchange = (e) => {
  settings.historyTurns = parseInt(e.target.value, 10) || 0;
  saveSettings();
};
$("setSendKey").value = settings.sendKey || "enter";
$("setSendKey").onchange = (e) => {
  settings.sendKey = e.target.value;
  saveSettings();
};
$("setPing").checked = notifyEnabled();
$("setPing").onchange = (e) => {
  setNotifyEnabled(e.target.checked);
};
var setBgAlertsEl = $("setBgAlerts");
if (setBgAlertsEl) {
  setBgAlertsEl.checked = notifyEnabled();
  setBgAlertsEl.onchange = (e) => {
    setNotifyEnabled(e.target.checked);
  };
}
var bgAlertsPermBtnEl = $("bgAlertsPermBtn");
if (bgAlertsPermBtnEl) {
  bgAlertsPermBtnEl.onclick = () => {
    try {
      if (window.GhostNative && window.GhostNative.openNotificationSettings)
        window.GhostNative.openNotificationSettings();
    } catch (e) {
    }
  };
}
function refreshBgAlertsRow() {
  const row = $("bgAlertsPermRow");
  if (!row) return;
  let denied = false;
  try {
    denied = !!(window.GhostNative && window.GhostNative.notificationsGranted && !window.GhostNative.notificationsGranted());
  } catch (e) {
    denied = false;
  }
  row.classList.toggle("hidden", !denied);
}
refreshBgAlertsRow();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshBgAlertsRow();
});
$("setTimestamps").checked = !!settings.timestamps;
$("setTimestamps").onchange = (e) => {
  settings.timestamps = e.target.checked;
  saveSettings();
};
function applyChatDisplay() {
  document.body.classList.toggle(
    "chat-compact",
    !!settings.compactChat
  );
  document.body.classList.toggle(
    "reduce-motion",
    !!settings.reduceMotion
  );
  const fam = {
    consolas: "Consolas, 'Courier New', monospace",
    courier: "'Courier New', Courier, monospace"
  }[settings.fontFamily];
  if (fam) document.documentElement.style.setProperty(
    "--ghost-font-family",
    fam
  );
  else document.documentElement.style.removeProperty(
    "--ghost-font-family"
  );
}
$("setFontFamily").value = settings.fontFamily || "default";
$("setFontFamily").onchange = (e) => {
  settings.fontFamily = e.target.value;
  saveSettings();
  applyChatDisplay();
};
$("setCompactChat").checked = !!settings.compactChat;
$("setCompactChat").onchange = (e) => {
  settings.compactChat = e.target.checked;
  saveSettings();
  applyChatDisplay();
};
$("setReduceMotion").checked = !!settings.reduceMotion;
$("setReduceMotion").onchange = (e) => {
  settings.reduceMotion = e.target.checked;
  saveSettings();
  applyChatDisplay();
};
applyChatDisplay();
syncChatControls();
for (const p of QUICK_PROMPTS) {
  const b = document.createElement("button");
  b.className = "chip";
  b.textContent = p.label;
  b.title = "Fill the chat box with this prompt";
  b.onclick = () => {
    $("chatText").value = quickPromptText(p.id, currentFile);
    $("chatText").focus();
  };
  $("chatChips").appendChild(b);
}
$("regenBtn").onclick = () => $("toolRegen").click();
$("exportChatBtn").onclick = () => exportChatAs($("exportFmt").value);
$("copyLastBtn").onclick = async () => {
  let last = "";
  for (let i = history2.length - 1; i >= 0; i--) {
    if (history2[i].role === "assistant") {
      last = history2[i].content;
      break;
    }
  }
  if (!last) {
    alert("No answer to copy yet.");
    return;
  }
  try {
    await navigator.clipboard.writeText(last);
    $("copyLastBtn").textContent = "\u2713 Copied";
    setTimeout(() => {
      $("copyLastBtn").textContent = "\u29C9 Copy last answer";
    }, 1500);
  } catch (e) {
    alert("Copy is not available here - the answer is in the chat log above.");
  }
};
function draftStorageKey() {
  return historyScope ? chatDraftKey(historyScope) + ":" + activeSession : null;
}
function saveChatDraft() {
  const k = draftStorageKey();
  if (!k) return;
  try {
    const v = $("chatText").value;
    if (v) localStorage.setItem(k, v);
    else localStorage.removeItem(k);
  } catch (e) {
  }
}
function clearChatDraft() {
  const k = draftStorageKey();
  if (k) {
    try {
      localStorage.removeItem(k);
    } catch (e) {
    }
  }
}
function growChatText() {
  const ta = $("chatText");
  ta.style.height = "auto";
  ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
}
function updateChatCount() {
  $("chatCount").textContent = counterText($("chatText").value);
}
function restoreChatDraft() {
  const k = draftStorageKey();
  if (!k) return;
  try {
    const v = localStorage.getItem(k);
    if (v && !$("chatText").value) {
      $("chatText").value = v;
      growChatText();
      updateChatCount();
    }
  } catch (e) {
  }
}
$("chatText").addEventListener("input", () => {
  growChatText();
  updateChatCount();
  saveChatDraft();
});
updateChatCount();
$("continueBtn").onclick = () => {
  if (chatAbort) return;
  if (!history2.length) {
    alert("Nothing to continue yet - ask something first.");
    return;
  }
  $("chatText").value = CONTINUE_TEXT;
  sendChat();
};
var chatSessions = [{ id: "s1", name: "Chat 1" }];
var activeSession = "s1";
function sessionsKey() {
  return "ghostide-sessions:" + historyScope;
}
function activeSessionKey() {
  return "ghostide-activesession:" + historyScope;
}
function persistSessions() {
  if (!historyScope) return;
  try {
    localStorage.setItem(
      sessionsKey(),
      JSON.stringify(chatSessions)
    );
    localStorage.setItem(activeSessionKey(), activeSession);
  } catch (e) {
  }
}
function renderSessionSel() {
  const sel = $("sessionSel");
  sel.innerHTML = "";
  for (const s of chatSessions) {
    const o = document.createElement("option");
    o.value = s.id;
    o.textContent = (loadStars().includes(s.id) ? "\u2605 " : "") + sessionOptionLabel(s, storedHistLen(s.id));
    sel.appendChild(o);
  }
  sel.value = activeSession;
}
function loadSessions() {
  chatSessions = [{ id: "s1", name: "Chat 1" }];
  activeSession = "s1";
  if (historyScope) {
    try {
      chatSessions = normalizeSessions(JSON.parse(
        localStorage.getItem(sessionsKey()) || "[]"
      ));
      const saved = localStorage.getItem(activeSessionKey());
      if (saved && chatSessions.some((s) => s.id === saved))
        activeSession = saved;
    } catch (e) {
    }
  }
  renderSessionSel();
}
function switchSession(id) {
  if (id === activeSession) {
    renderSessionSel();
    return;
  }
  saveHistory();
  activeSession = id;
  primerContext = null;
  recallContext = null;
  recallTaskLabel = "";
  persistSessions();
  renderSessionSel();
  loadHistory();
}
$("sessionSel").onchange = (e) => switchSession(e.target.value);
$("sessionNew").onclick = () => {
  const id = "s" + Date.now().toString(36);
  chatSessions.push({ id, name: nextSessionName(chatSessions) });
  persistSessions();
  switchSession(id);
};
$("sessionRename").onclick = () => {
  const cur = chatSessions.find((s) => s.id === activeSession);
  if (!cur) return;
  const name = prompt("Rename this chat", cur.name);
  if (name === null) return;
  const clean = name.trim().slice(0, 40);
  if (clean) {
    cur.name = clean;
    persistSessions();
  }
  renderSessionSel();
};
$("sessionDel").onclick = () => {
  const cur = chatSessions.find((s) => s.id === activeSession);
  if (!cur) return;
  const r = removeSession(chatSessions, cur.id);
  if (!r.removed) {
    alert("This is the only chat for this project.");
    return;
  }
  if (!confirm('Delete the chat "' + cur.name + '"?')) return;
  try {
    localStorage.removeItem(
      sessionHistoryKey(historyScope, cur.id)
    );
  } catch (e) {
  }
  chatSessions = r.list;
  activeSession = chatSessions[0].id;
  persistSessions();
  renderSessionSel();
  loadHistory();
};
var promptLib = [];
try {
  promptLib = normalizePrompts(JSON.parse(
    localStorage.getItem("ghostide-prompts") || "[]"
  ));
} catch (e) {
  promptLib = [];
}
function persistPrompts() {
  try {
    localStorage.setItem(
      "ghostide-prompts",
      JSON.stringify(promptLib)
    );
  } catch (e) {
  }
}
function renderPromptSel() {
  const sel = $("promptSel");
  sel.innerHTML = "";
  const head = document.createElement("option");
  head.value = "";
  head.textContent = promptLib.length ? "Saved prompts\u2026" : "No saved prompts yet";
  sel.appendChild(head);
  for (const p of promptLib) {
    const o = document.createElement("option");
    o.value = p.name;
    o.textContent = p.name;
    sel.appendChild(o);
  }
}
renderPromptSel();
$("promptSave").onclick = () => {
  const text = $("chatText").value.trim();
  if (!text) {
    alert("Type the prompt in the chat box first.");
    return;
  }
  const name = prompt(
    "Name this prompt",
    text.slice(0, 30)
  );
  if (name === null) return;
  promptLib = upsertPrompt(promptLib, name, text);
  persistPrompts();
  renderPromptSel();
  $("promptSel").value = name.trim().slice(0, 40);
};
$("promptInsert").onclick = () => {
  const p = promptByName(promptLib, $("promptSel").value);
  if (!p) {
    alert("Pick a saved prompt first.");
    return;
  }
  $("chatText").value = p.text;
  growChatText();
  updateChatCount();
  saveChatDraft();
  $("chatText").focus();
};
$("promptDel").onclick = () => {
  const name = $("promptSel").value;
  if (!name) {
    alert("Pick a saved prompt first.");
    return;
  }
  if (!confirm('Delete the prompt "' + name + '"?')) return;
  promptLib = removePrompt(promptLib, name);
  persistPrompts();
  renderPromptSel();
};
function syncTempControls() {
  $("setTemp").value = settings.temperature;
  $("setTempVal").textContent = settings.temperature;
  $("chatTemp").value = settings.temperature;
  $("chatTempVal").textContent = settings.temperature;
}
function setTemperature(v) {
  settings.temperature = v;
  saveSettings();
  syncTempControls();
}
$("setTemp").oninput = () => setTemperature(parseFloat($("setTemp").value));
$("chatTemp").oninput = () => setTemperature(parseFloat($("chatTemp").value));
$("tempPrecise").onclick = () => setTemperature(TEMP_PRESETS.precise);
$("tempBalanced").onclick = () => setTemperature(TEMP_PRESETS.balanced);
$("tempCreative").onclick = () => setTemperature(TEMP_PRESETS.creative);
$("setCustomTokens").value = settings.customTokens || 1024;
$("setCustomTokens").onchange = (e) => {
  const n = parseInt(e.target.value, 10);
  if (n >= 128 && n <= 2048) {
    settings.customTokens = n;
    saveSettings();
  }
};
syncTempControls();
function applyEditorReading() {
  const st = readingState(settings);
  document.documentElement.style.setProperty(
    "--ghost-line-height",
    st.lineHeight
  );
  for (const cl of [
    "lig-off",
    "linenums-off",
    "activeline-off"
  ])
    document.body.classList.toggle(cl, st.classes.includes(cl));
}
$("setLineHeight").value = settings.lineHeight || "1.45";
$("setLineHeight").onchange = (e) => {
  settings.lineHeight = e.target.value;
  saveSettings();
  applyEditorReading();
};
$("setLigatures").checked = settings.ligatures !== false;
$("setLigatures").onchange = (e) => {
  settings.ligatures = e.target.checked;
  saveSettings();
  applyEditorReading();
};
$("setLineNumbers").checked = settings.lineNumbers !== false;
$("setLineNumbers").onchange = (e) => {
  settings.lineNumbers = e.target.checked;
  saveSettings();
  applyEditorReading();
};
$("setActiveLine").checked = settings.activeLine !== false;
$("setActiveLine").onchange = (e) => {
  settings.activeLine = e.target.checked;
  saveSettings();
  applyEditorReading();
};
applyEditorReading();
function updateChatStats() {
  const el = $("chatStats");
  if (el) el.textContent = chatStatsText(history2);
}
async function exportChatAs(format) {
  hideTools();
  if (!history2.length) {
    alert("No chat to export yet.");
    return;
  }
  const stamp = (/* @__PURE__ */ new Date()).toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const build = {
    md: chatToMarkdown,
    txt: chatToText,
    html: chatToHtml
  }[format] || chatToMarkdown;
  const ext = {
    md: "md",
    txt: "txt",
    html: "html"
  }[format] || "md";
  const name = "chat-export-" + stamp + "." + ext;
  const d = await postJson(
    "/api/file",
    { path: name, content: build(history2) }
  );
  if (d.error) {
    alert(d.error);
    return;
  }
  await loadFiles();
  alert("Chat saved to " + name + " in the workspace.");
}
$("copyWholeBtn").onclick = async () => {
  if (!history2.length) {
    alert("No chat to copy yet.");
    return;
  }
  try {
    await navigator.clipboard.writeText(
      chatToText(history2)
    );
    $("copyWholeBtn").textContent = "\u2713 Copied";
    setTimeout(() => {
      $("copyWholeBtn").textContent = "\u29C9 Whole chat";
    }, 1500);
  } catch (e) {
    alert("Copy is not available here.");
  }
};
updateChatStats();
function runSlash(s) {
  if (s.kind === "ai") {
    aiAction(s.cmd, s.arg);
    return;
  }
  if (s.cmd === "clear") {
    $("clearChatBtn").click();
    return;
  }
  if (s.cmd === "export") {
    exportChatAs($("exportFmt").value);
    return;
  }
  if (s.cmd === "regen") {
    $("toolRegen").click();
    return;
  }
  if (s.cmd === "rename") {
    const name = String(s.arg || "").trim().slice(0, 60);
    const cur = chatSessions.find(
      (x) => x.id === activeSession
    );
    if (name && cur) {
      cur.name = name;
      persistSessions();
      renderSessionSel();
      addMsg("SYSTEM", "Chat renamed to " + name + ".");
    }
    return;
  }
  if (s.cmd === "star") {
    $("sessionStar").click();
    return;
  }
  if (s.cmd === "scratch") {
    $("toolScratch").click();
    return;
  }
  if (s.cmd === "backup") {
    $("toolBackup").click();
    return;
  }
  if (s.cmd === "sees") {
    $("sysPreviewBtn").click();
    return;
  }
  if (s.cmd === "help") {
    addMsg("SYSTEM", slashHelpText());
    return;
  }
}
function applyChatLook() {
  const st = displayState(settings);
  document.documentElement.style.setProperty(
    "--ghost-chat-fs",
    st.chatFs + "px"
  );
  document.documentElement.style.setProperty(
    "--ghost-chat-w",
    st.chatW + "px"
  );
  for (const cl of ["chat-bubbles", "no-roles"])
    document.body.classList.toggle(cl, st.classes.includes(cl));
}
$("setChatFs").value = String(settings.chatFs || "13");
$("setChatFs").onchange = (e) => {
  settings.chatFs = e.target.value;
  saveSettings();
  applyChatLook();
};
$("setChatWidth").value = String(settings.chatWidth || "360");
$("setChatWidth").onchange = (e) => {
  settings.chatWidth = e.target.value;
  saveSettings();
  applyChatLook();
};
$("setBubbles").checked = settings.bubbles === true;
$("setBubbles").onchange = (e) => {
  settings.bubbles = e.target.checked;
  saveSettings();
  applyChatLook();
};
$("setRoleLabels").checked = settings.roleLabels !== false;
$("setRoleLabels").onchange = (e) => {
  settings.roleLabels = e.target.checked;
  saveSettings();
  applyChatLook();
};
applyChatLook();
$("setSliceBudget").value = String(clampSliceBudget(settings.sliceBudget));
$("setSliceBudget").onchange = (e) => {
  settings.sliceBudget = parseInt(e.target.value, 10);
  saveSettings();
};
$("setAttachSelection").checked = settings.attachSelection !== false;
$("setAttachSelection").onchange = (e) => {
  settings.attachSelection = e.target.checked;
  saveSettings();
};
$("setAttachDiff").checked = settings.attachDiff === true;
$("setAttachDiff").onchange = (e) => {
  settings.attachDiff = e.target.checked;
  saveSettings();
};
var setFirstHit = null;
function filterSettings() {
  setFirstHit = null;
  const q = $("setSearch").value.trim().toLowerCase();
  const rows = $("settingsPanel").querySelectorAll("h4, label, .optRow");
  let h4 = null;
  let anyVisible = false;
  const flush = () => {
    if (h4) h4.style.display = !q || anyVisible ? "" : "none";
  };
  for (const el of rows) {
    if (el.tagName === "H4") {
      flush();
      h4 = el;
      anyVisible = false;
      continue;
    }
    const show = rowMatches(el.textContent, q);
    el.style.display = show ? "" : "none";
    el.classList.toggle("setHit", !!q && show);
    if (show) {
      anyVisible = true;
      if (q && !setFirstHit) setFirstHit = el;
    }
  }
  flush();
}
$("setSearch").addEventListener("input", filterSettings);
$("setSearch").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && setFirstHit) {
    e.preventDefault();
    setFirstHit.scrollIntoView({ block: "center" });
  }
});
$("setResetBtn").onclick = () => {
  if (!confirm("Reset ALL settings to defaults? Chats and files are not touched.")) return;
  try {
    localStorage.removeItem("ghostide-settings");
    localStorage.removeItem("ghostide-notify");
  } catch (e) {
  }
  location.reload();
};
$("setExportBtn").onclick = () => {
  const blob = new Blob(
    [JSON.stringify(settings, null, 2)],
    { type: "application/json" }
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "ghostide-settings.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2e3);
};
$("setImportBtn").onclick = () => $("setImportFile").click();
$("setImportFile").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const obj = JSON.parse(await f.text());
    const clean = sanitizeImportedSettings(obj, settings);
    if (!clean) {
      alert("That file has no recognizable settings.");
      return;
    }
    Object.assign(settings, clean);
    saveSettings();
    alert("Settings imported. Reloading to apply them.");
    location.reload();
  } catch (err) {
    alert("Could not read that settings file.");
  }
  e.target.value = "";
};
function attachEditBtn(wrap, idx) {
  if (!wrap) return;
  const b = document.createElement("button");
  b.className = "msgCopy";
  b.textContent = "\u270E Edit & resend";
  b.onclick = () => editUserTurn(idx);
  wrap.appendChild(b);
}
function editUserTurn(idx) {
  const t = trimForEdit(history2, idx);
  if (!t) return;
  if (!confirm("Edit this message? Everything after it in this chat will be removed.")) return;
  history2.length = 0;
  for (const m of t.kept) history2.push(m);
  saveHistory();
  loadHistory();
  $("chatText").value = t.text;
  growChatText();
  updateChatCount();
  saveChatDraft();
  $("chatText").focus();
}
function applyChatFind() {
  const q = $("chatFind").value.trim().toLowerCase();
  const msgs = $("chatLog").querySelectorAll(".msg");
  let shown = 0;
  msgs.forEach((el) => {
    const hit = msgMatches(el.textContent, q);
    el.style.display = hit ? "" : "none";
    if (hit && q) shown++;
  });
  $("chatFindCount").textContent = q ? shown + " of " + msgs.length + " messages match" : "";
}
$("chatFind").addEventListener("input", applyChatFind);
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const inEditor = e.target && e.target.closest && e.target.closest(".cm-editor");
  if (e.key === ".") {
    e.preventDefault();
    $("chatText").focus();
    return;
  }
  if (inEditor) return;
  if (e.key === "/") {
    e.preventDefault();
    $("chatOptsBtn").click();
  } else if (e.key.toLowerCase() === "l" && !e.shiftKey) {
    e.preventDefault();
    $("clearChatBtn").click();
  } else if (e.shiftKey && e.key === "ArrowDown") {
    e.preventDefault();
    switchSession(stepSession(chatSessions, activeSession, 1));
  } else if (e.shiftKey && e.key === "ArrowUp") {
    e.preventDefault();
    switchSession(stepSession(chatSessions, activeSession, -1));
  }
});
$("shortcutBtn").onclick = () => addMsg("SYSTEM", shortcutHelpText());
$("toolHelp").onclick = () => {
  hideTools();
  addMsg("SYSTEM", buildHelpText());
};
function applyAccent() {
  const p = accentPair(settings.accent);
  document.documentElement.style.setProperty("--ghost-accent", p.base);
  document.documentElement.style.setProperty("--ghost-accent-hi", p.hi);
}
$("setAccent").value = settings.accent;
$("setAccent").onchange = (e) => {
  settings.accent = e.target.value;
  saveSettings();
  applyAccent();
};
applyAccent();
var actx = null;
function playNotifySound() {
  const spec = beepSpec(settings.notifySound);
  if (!spec.length) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    actx = actx || new AC();
    if (actx.state === "suspended") actx.resume();
    const t0 = actx.currentTime;
    for (const b of spec) {
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = "sine";
      o.frequency.value = b.f;
      g.gain.setValueAtTime(1e-4, t0 + b.at);
      g.gain.exponentialRampToValueAtTime(
        0.18,
        t0 + b.at + 0.02
      );
      g.gain.exponentialRampToValueAtTime(
        1e-4,
        t0 + b.at + b.d
      );
      o.connect(g);
      g.connect(actx.destination);
      o.start(t0 + b.at);
      o.stop(t0 + b.at + b.d + 0.05);
    }
  } catch (e) {
  }
}
$("setSound").value = settings.notifySound;
$("setSound").onchange = (e) => {
  settings.notifySound = e.target.value;
  saveSettings();
  playNotifySound();
};
$("setSoundTest").onclick = () => playNotifySound();
function collectLocalMap() {
  const map = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      map[k] = localStorage.getItem(k);
    }
  } catch (e) {
  }
  return map;
}
$("setExportData").onclick = () => {
  download(
    "ghostide-backup.json",
    JSON.stringify(buildBackup(collectLocalMap()), null, 1),
    "application/json"
  );
};
$("setImportData").onclick = () => pickTextFile((text) => {
  const data = parseBackup(text);
  if (!data) {
    alert("That file is not a valid GhostIDE backup.");
    return;
  }
  if (!confirm("Import this backup? It replaces the matching local data (settings, prompts, chats, drafts) and reloads the app.")) return;
  for (const k of Object.keys(data)) {
    try {
      localStorage.setItem(k, data[k]);
    } catch (e) {
    }
  }
  location.reload();
});
$("setAutoScroll").checked = settings.autoScroll !== false;
$("setAutoScroll").onchange = (e) => {
  settings.autoScroll = e.target.checked;
  saveSettings();
};
var sentList = [];
try {
  sentList = JSON.parse(
    localStorage.getItem("ghostide-sent") || "[]"
  );
  if (!Array.isArray(sentList)) sentList = [];
} catch (e) {
  sentList = [];
}
var sentIdx = -1;
var sentDraft = "";
function recordSent(text) {
  sentList = pushSent(sentList, text);
  sentIdx = -1;
  try {
    localStorage.setItem(
      "ghostide-sent",
      JSON.stringify(sentList)
    );
  } catch (e) {
  }
}
$("chatText").addEventListener("keydown", (e) => {
  if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
  const ta = $("chatText");
  const before = ta.value.slice(0, ta.selectionStart);
  const after = ta.value.slice(ta.selectionEnd);
  if (e.key === "ArrowUp" && before.includes("\n")) return;
  if (e.key === "ArrowDown" && after.includes("\n")) return;
  const step = navSent(
    sentList,
    sentIdx,
    e.key === "ArrowUp" ? -1 : 1
  );
  if (step.idx === sentIdx && step.text === null) return;
  e.preventDefault();
  if (sentIdx === -1 && step.idx !== -1)
    sentDraft = ta.value;
  sentIdx = step.idx;
  ta.value = step.idx === -1 ? sentDraft : step.text;
  growChatText();
  updateChatCount();
  ta.setSelectionRange(ta.value.length, ta.value.length);
});
function storedHistLen(sid) {
  try {
    const items = JSON.parse(localStorage.getItem(
      sessionHistoryKey(historyScope, sid)
    ) || "[]");
    return Array.isArray(items) ? items.length : 0;
  } catch (e) {
    return 0;
  }
}
$("sessionDup").onclick = () => {
  const plan = planDuplicate(
    chatSessions,
    activeSession,
    "s" + Date.now().toString(36)
  );
  if (!plan) return;
  saveHistory();
  try {
    const raw = localStorage.getItem(
      sessionHistoryKey(historyScope, activeSession)
    );
    if (raw) localStorage.setItem(
      sessionHistoryKey(historyScope, plan.copy.id),
      raw
    );
  } catch (e) {
  }
  chatSessions = plan.list;
  persistSessions();
  switchSession(plan.copy.id);
  addMsg("SYSTEM", 'Duplicated this chat as "' + plan.copy.name + '".');
};
function loadProfiles() {
  try {
    const o = JSON.parse(
      localStorage.getItem("ghostide-profiles") || "{}"
    );
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch (e) {
    return {};
  }
}
function saveProfiles(all) {
  try {
    localStorage.setItem(
      "ghostide-profiles",
      JSON.stringify(all)
    );
  } catch (e) {
  }
}
function renderProfSel() {
  const sel = $("profSel");
  sel.innerHTML = "";
  for (const n of profileNames(loadProfiles())) {
    const o = document.createElement("option");
    o.value = n;
    o.textContent = n;
    sel.appendChild(o);
  }
}
$("profSave").onclick = () => {
  const name = (prompt("Profile name:", "My setup") || "").trim().slice(0, 40);
  if (!name) return;
  const all = loadProfiles();
  all[name] = JSON.parse(JSON.stringify(settings));
  saveProfiles(all);
  renderProfSel();
  $("profSel").value = name;
};
$("profApply").onclick = () => {
  const name = $("profSel").value;
  const all = loadProfiles();
  if (!name || !all[name]) {
    alert("Pick a profile first.");
    return;
  }
  Object.assign(settings, applyProfile(settings, all[name]));
  saveSettings();
  location.reload();
};
$("profDelete").onclick = () => {
  const name = $("profSel").value;
  const all = loadProfiles();
  if (!name || !all[name]) return;
  if (!confirm('Delete profile "' + name + '"?')) return;
  delete all[name];
  saveProfiles(all);
  renderProfSel();
};
renderProfSel();
var pinnedFiles = [];
function loadPinned() {
  pinnedFiles = [];
  try {
    const a = JSON.parse(localStorage.getItem(
      pinKey(historyScope)
    ) || "[]");
    if (Array.isArray(a))
      pinnedFiles = a.filter((p) => typeof p === "string").slice(-PIN_CAP);
  } catch (e) {
  }
  renderPinChips();
}
function savePinned() {
  try {
    localStorage.setItem(
      pinKey(historyScope),
      JSON.stringify(pinnedFiles)
    );
  } catch (e) {
  }
  renderPinChips();
}
function renderPinChips() {
  const box = $("pinChips");
  if (!box) return;
  box.innerHTML = "";
  for (const p of pinnedFiles) {
    const c = document.createElement("button");
    c.textContent = "\u{1F4CC} " + p + " \xD7";
    c.title = "Unpin " + p;
    c.onclick = () => {
      pinnedFiles = togglePin(pinnedFiles, p);
      savePinned();
    };
    box.appendChild(c);
  }
}
$("pinFileBtn").onclick = () => {
  if (!currentFile) {
    alert("Open a file first, then pin it.");
    return;
  }
  pinnedFiles = togglePin(pinnedFiles, currentFile);
  savePinned();
};
$("toolScratch").onclick = () => {
  hideTools();
  try {
    $("scratchText").value = localStorage.getItem("ghostide-scratch") || "";
  } catch (e) {
  }
  $("scratchPanel").classList.remove("hidden");
  $("scratchText").focus();
};
$("scratchClose").onclick = () => $("scratchPanel").classList.add("hidden");
$("scratchText").addEventListener("input", (e) => {
  try {
    localStorage.setItem("ghostide-scratch", e.target.value);
  } catch (err) {
  }
});
$("scratchToChat").onclick = () => {
  const t = trimScratch($("scratchText").value);
  if (!t) {
    alert("The scratchpad is empty.");
    return;
  }
  $("chatText").value = t;
  growChatText();
  updateChatCount();
  saveChatDraft();
  $("scratchPanel").classList.add("hidden");
  $("chatText").focus();
};
$("scratchSave").onclick = async () => {
  const t = trimScratch($("scratchText").value);
  if (!t) {
    alert("The scratchpad is empty.");
    return;
  }
  const d = await postJson(
    "/api/file",
    { path: "scratchpad.md", content: t }
  );
  if (d.error) {
    alert(d.error);
    return;
  }
  await loadFiles();
  addMsg("SYSTEM", "Scratchpad saved as scratchpad.md.");
};
function applyAppear2() {
  document.body.classList.toggle(
    "density-compact",
    !!settings.density
  );
  const stack = chatFontStack(settings.chatFont);
  if (stack)
    document.documentElement.style.setProperty("--ghost-chat-font", stack);
  else
    document.documentElement.style.removeProperty("--ghost-chat-font");
}
$("setDensity").checked = !!settings.density;
$("setDensity").onchange = (e) => {
  settings.density = e.target.checked;
  saveSettings();
  applyAppear2();
};
$("setChatFont").value = settings.chatFont;
$("setChatFont").onchange = (e) => {
  settings.chatFont = e.target.value;
  saveSettings();
  applyAppear2();
};
applyAppear2();
try {
  const lr = localStorage.getItem("ghostide-lastrun");
  if (lr) $("lastRun").textContent = lr;
} catch (e) {
}
$("toolExportAll").onclick = () => {
  hideTools();
  saveHistory();
  const parts = [];
  for (const s of chatSessions) {
    let items = [];
    try {
      items = JSON.parse(localStorage.getItem(
        sessionHistoryKey(historyScope, s.id)
      ) || "[]");
    } catch (e) {
    }
    if (Array.isArray(items) && items.length)
      parts.push(titledMarkdown(
        chatToMarkdown(items),
        s.name
      ));
  }
  const out = allChatsExport(parts);
  if (!out) {
    alert("No chats with messages in this project yet.");
    return;
  }
  download("ghostide-all-chats.md", out, "text/markdown");
};
$("promptExport").onclick = () => {
  const list = promptLib;
  if (!list.length) {
    alert("No saved prompts yet.");
    return;
  }
  download(
    "ghostide-prompts.json",
    JSON.stringify(list, null, 1),
    "application/json"
  );
};
async function checkWhatsNew() {
  try {
    const r = await fetch("changelog.json");
    const d = await r.json();
    const entries = d.entries || [];
    if (!entries.length) return;
    const seen = localStorage.getItem(
      "ghostide-seen-version"
    );
    const fresh = whatsNew(entries, seen);
    localStorage.setItem(
      "ghostide-seen-version",
      entries[0].version
    );
    if (fresh) addMsg("SYSTEM", whatsNewText(fresh));
  } catch (e) {
  }
}
setTimeout(checkWhatsNew, 1200);
$("copyPathBtn").onclick = async () => {
  if (!currentFile) {
    alert("No file is open.");
    return;
  }
  try {
    await navigator.clipboard.writeText(currentFile);
    $("copyPathBtn").textContent = "\u2713 Path";
    setTimeout(() => {
      $("copyPathBtn").textContent = "\u29C9 Path";
    }, 1200);
  } catch (e) {
  }
};
$("copyFileBtn").onclick = async () => {
  if (!currentFile) {
    alert("No file is open.");
    return;
  }
  try {
    await navigator.clipboard.writeText(
      view.state.doc.toString()
    );
    $("copyFileBtn").textContent = "\u2713 File";
    setTimeout(() => {
      $("copyFileBtn").textContent = "\u29C9 File";
    }, 1200);
  } catch (e) {
  }
};
function applyLineOp(op) {
  const doc = view.state.doc;
  const head = view.state.selection.main.head;
  const line = doc.lineAt(head);
  const idx = line.number - 1;
  const col = head - line.from;
  const lines = [];
  for (let i = 1; i <= doc.lines; i++)
    lines.push(doc.line(i).text);
  const plan = planLineOp(lines, idx, op);
  if (!plan) return;
  let anchor = 0;
  for (let i = 0; i < plan.idx; i++)
    anchor += plan.lines[i].length + 1;
  anchor += Math.min(col, plan.lines[plan.idx].length);
  view.dispatch({
    changes: {
      from: 0,
      to: doc.length,
      insert: plan.lines.join("\n")
    },
    selection: { anchor }
  });
  view.focus();
}
$("lineDup").onclick = () => applyLineOp("dup");
$("lineUp").onclick = () => applyLineOp("up");
$("lineDown").onclick = () => applyLineOp("down");
$("lineDel").onclick = () => applyLineOp("del");
document.addEventListener("keydown", (e) => {
  if (!e.altKey) return;
  const inEditor = e.target && e.target.closest && e.target.closest(".cm-editor");
  if (!inEditor) return;
  if (e.key === "ArrowUp") {
    e.preventDefault();
    applyLineOp("up");
  } else if (e.key === "ArrowDown") {
    e.preventDefault();
    applyLineOp("down");
  } else if (e.key.toLowerCase() === "d") {
    e.preventDefault();
    applyLineOp("dup");
  }
});
function maybeAutoName(text) {
  const s = chatSessions.find(
    (x) => x.id === activeSession
  );
  if (!s || !isDefaultChatName(s.name)) return;
  const users = history2.filter(
    (m) => m.role === "user"
  ).length;
  if (users !== 1) return;
  const name = autoChatName(text);
  if (!name) return;
  s.name = name;
  persistSessions();
  renderSessionSel();
}
function starredKey() {
  return "ghostide-starred:" + historyScope;
}
function loadStars() {
  try {
    return parseStars(localStorage.getItem(starredKey()));
  } catch (e) {
    return [];
  }
}
function persistStars(list) {
  try {
    localStorage.setItem(
      starredKey(),
      JSON.stringify(list)
    );
  } catch (e) {
  }
}
function sortSessionsByStars() {
  const stars = loadStars();
  chatSessions.sort((a, b) => (stars.includes(b.id) ? 1 : 0) - (stars.includes(a.id) ? 1 : 0));
}
$("sessionStar").onclick = () => {
  persistStars(toggleStar(loadStars(), activeSession));
  sortSessionsByStars();
  persistSessions();
  renderSessionSel();
};
$("sysPreviewBtn").onclick = () => {
  addMsg("SYSTEM", "What Ghost sees:\n" + systemPreview({
    style: settings.chatStyle,
    persona: personaSuffix(settings.chatStyle),
    custom: (settings.customInstructions || "").trim(),
    temp: settings.temperature,
    maxTok: answerMaxTokens(
      settings.chatLength,
      settings.shortAnswers,
      BEHAVIOR.chat.maxTokens,
      settings.customTokens
    ),
    budget: sliceBudget(),
    window: settings.historyWindow
  }));
};
function loadStarAnswers() {
  try {
    return parseStarAnswers(localStorage.getItem(
      "ghostide-starred-answers"
    ));
  } catch (e) {
    return [];
  }
}
function persistStarAnswers(list) {
  try {
    localStorage.setItem(
      "ghostide-starred-answers",
      JSON.stringify(list)
    );
  } catch (e) {
  }
}
$("toolStarred").onclick = () => {
  hideTools();
  const list = loadStarAnswers();
  if (!list.length) {
    addMsg("SYSTEM", "No starred answers yet. Star one from its message buttons.");
    return;
  }
  const recent = list.slice(-10).reverse();
  addMsg("SYSTEM", "Starred answers (" + list.length + ", showing " + recent.length + "):\n\n" + recent.map((x) => x.text).join("\n\n---\n\n"));
};
$("retryBtn").onclick = () => {
  const text = retryText(history2);
  if (!text) {
    alert("Nothing to retry: the last message already has its answer.");
    return;
  }
  history2.pop();
  saveHistory();
  $("chatText").value = text;
  sendChat();
};
$("tabCloseOthers").onclick = () => {
  if (!currentFile) return;
  for (const p of othersOf(tabOrder.slice(), currentFile))
    closeTab(p);
  renderTabs();
};
$("tabCloseAll").onclick = () => {
  for (const p of tabOrder.slice()) closeTab(p);
  renderTabs();
};
async function refreshAppInfo() {
  let version = "?";
  try {
    const r = await fetch("changelog.json");
    const d = await r.json();
    if (d.entries && d.entries.length)
      version = d.entries[0].version;
  } catch (e) {
  }
  const el = $("appInfo");
  if (el) el.textContent = appInfoText({
    version,
    chats: chatSessions.length,
    prompts: promptLib.length,
    profiles: Object.keys(loadProfiles()).length,
    starred: loadStarAnswers().length,
    eco: "25 packages / 2,642 tests"
  });
}
setTimeout(refreshAppInfo, 900);
function applyWrapChat() {
  document.body.classList.toggle(
    "chat-wrap",
    !!settings.wrapChat
  );
}
$("setWrapChat").checked = !!settings.wrapChat;
$("setWrapChat").onchange = (e) => {
  settings.wrapChat = e.target.checked;
  saveSettings();
  applyWrapChat();
};
applyWrapChat();
function bumpChatFs(dir) {
  settings.chatFs = stepFs(settings.chatFs, dir);
  $("setChatFs").value = String(settings.chatFs);
  saveSettings();
  applyChatLook();
}
$("fsDown").onclick = () => bumpChatFs(-1);
$("fsUp").onclick = () => bumpChatFs(1);
$("toolSearchChats").onclick = () => {
  hideTools();
  const q = prompt("Search all chats in this project:");
  if (!q || !q.trim()) return;
  saveHistory();
  const chats = [];
  for (const s of chatSessions) {
    let items = [];
    try {
      items = JSON.parse(localStorage.getItem(
        sessionHistoryKey(historyScope, s.id)
      ) || "[]");
    } catch (e) {
    }
    if (Array.isArray(items) && items.length)
      chats.push({ name: s.name, messages: items });
  }
  addMsg("SYSTEM", searchResultsText(
    q.trim(),
    searchChats(chats, q, 12)
  ));
};
$("summarizeBtn").onclick = () => {
  const req = summaryRequest(history2);
  if (!req) {
    alert("Not enough conversation to summarize yet.");
    return;
  }
  $("chatText").value = req;
  sendChat();
};
$("dupFileBtn").onclick = async () => {
  if (!currentFile) {
    alert("No file is open.");
    return;
  }
  const name = prompt("Duplicate as:", copyName(currentFile));
  if (!name || name === currentFile) return;
  const r = await fetch("/api/file?path=" + encodeURIComponent(currentFile));
  const d = await r.json();
  if (d.error) {
    alert(d.error);
    return;
  }
  const w = await fetch("/api/file", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: name,
      content: d.content || ""
    })
  });
  const wd = await w.json();
  if (wd.error) {
    alert(wd.error);
    return;
  }
  await loadFiles();
  openFile(name);
};
function syncJumpBtn() {
  const el = $("chatLog");
  $("jumpLatest").classList.toggle(
    "hidden",
    !showJump(
      el.scrollTop,
      el.clientHeight,
      el.scrollHeight
    )
  );
}
$("chatLog").addEventListener("scroll", syncJumpBtn);
$("jumpLatest").onclick = () => {
  const el = $("chatLog");
  el.scrollTop = el.scrollHeight;
  syncJumpBtn();
};
$("clearChatsBtn").onclick = () => {
  if (!confirm("Delete every chat in this project? This cannot be undone.")) return;
  for (const k of projectHistoryKeys(
    historyScope,
    chatSessions
  )) {
    try {
      localStorage.removeItem(k);
    } catch (e) {
    }
  }
  loadHistory();
  renderSessionSel();
};
$("speakLastBtn").onclick = () => {
  const text = lastAnswerOf(history2);
  if (!text) {
    alert("No answer to speak yet.");
    return;
  }
  if (!("speechSynthesis" in window)) {
    alert("Speech is not available on this device.");
    return;
  }
  if (speechSynthesis.speaking) {
    speechSynthesis.cancel();
    return;
  }
  speechSynthesis.speak(
    new SpeechSynthesisUtterance(speakText(text))
  );
};
$("toolAbout").onclick = async () => {
  hideTools();
  let entry = null, version = "?";
  try {
    const r = await fetch("changelog.json");
    const d = await r.json();
    if (d.entries && d.entries.length) {
      entry = d.entries[0];
      version = entry.version;
    }
  } catch (e) {
  }
  let evidence = "";
  try {
    const hr = await fetch("/api/health");
    const h = await hr.json();
    const parts = [];
    if (h.backupFormats) parts.push(
      "backups v" + h.backupFormats.join(" + v")
    );
    if (h.pairRequired) parts.push(
      "pairing required for other devices"
    );
    if (h.targetSdk) parts.push("target SDK " + h.targetSdk);
    evidence = parts.join(" \xB7 ");
  } catch (e) {
  }
  addMsg("SYSTEM", aboutText(appInfoText({
    version,
    chats: chatSessions.length,
    prompts: promptLib.length,
    profiles: Object.keys(loadProfiles()).length,
    starred: loadStarAnswers().length,
    eco: "25 packages / 2,642 tests"
  }), entry, evidence));
};
$("toolsBtn").onclick = () => $("toolsPanel").classList.toggle("hidden");
$("toolsClose").onclick = () => $("toolsPanel").classList.add("hidden");
function hideTools() {
  $("toolsPanel").classList.add("hidden");
}
function codeForAi() {
  const sel = view.state.selection.main;
  const doc = view.state.doc.toString();
  const picked = sel.empty ? doc : doc.slice(sel.from, sel.to);
  return picked.slice(0, BEHAVIOR.context.fileChars);
}
function aiAction(kind, note) {
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  const fence = "```\n" + codeForAi() + "\n```";
  const prompts = {
    explain: "Explain what this code from " + currentFile + " does, briefly, and flag anything risky or buggy:\n" + fence,
    fix: "Find and fix the bugs in this code from " + currentFile + ". Return the full corrected code, then one line per fix:\n" + fence,
    tests: "Write tests for this code from " + currentFile + " (pytest for Python, node:test for JS). Return the complete test file only:\n" + fence,
    doc: "Add clear docstrings and comments to this code from " + currentFile + " without changing its behavior. Return the full updated file:\n" + fence
  };
  hideTools();
  $("chatText").value = prompts[kind] + (note ? "\n\nAlso: " + note : "");
  sendChat();
}
$("aiExplain").onclick = () => aiAction("explain");
$("aiFix").onclick = () => aiAction("fix");
$("aiTests").onclick = () => aiAction("tests");
$("aiDoc").onclick = () => aiAction("doc");
function escHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function mdDir(p) {
  return p && p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
}
function mdResolve(base, rel) {
  if (/^(https?:|data:|#|\/)/.test(rel)) return rel;
  const parts = (base ? base.split("/") : []).concat(rel.split("/"));
  const out = [];
  for (const part of parts) {
    if (part === "." || part === "") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
}
function renderMarkdown(src, basePath) {
  const base = basePath || "";
  const lines = escHtml(src).split("\n");
  let html2 = "";
  let fence = null;
  let listType = null;
  let quoteBuf = [];
  let tableBuf = [];
  const closeList = () => {
    if (listType) {
      html2 += "</" + listType + ">";
      listType = null;
    }
  };
  const flushQuote = () => {
    if (quoteBuf.length) {
      html2 += "<blockquote>" + quoteBuf.map((q) => "<p>" + inline(q) + "</p>").join("") + "</blockquote>";
      quoteBuf = [];
    }
  };
  const flushTable = () => {
    if (!tableBuf.length) return;
    const rows = tableBuf.map((r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
    tableBuf = [];
    const isSep = (r) => r.every((c) => /^:?-{2,}:?$/.test(c));
    if (rows.length > 1 && isSep(rows[1])) {
      html2 += "<table><thead><tr>" + rows[0].map((c) => "<th>" + inline(c) + "</th>").join("") + "</tr></thead><tbody>";
      for (const r of rows.slice(2)) {
        html2 += "<tr>" + r.map((c) => "<td>" + inline(c) + "</td>").join("") + "</tr>";
      }
      html2 += "</tbody></table>";
    } else {
      for (const r of rows) {
        html2 += "<p>" + inline(r.join(" | ")) + "</p>";
      }
    }
  };
  const escQ = (s) => s.replace(/"/g, "&quot;");
  const inline = (t) => t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, s) => '<img alt="' + escQ(alt) + '" src="' + (/^(https?:|data:)/i.test(s) ? escQ(s) : "/api/raw?path=" + encodeURIComponent(mdResolve(base, s))) + '">').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, href) => {
    if (/^https?:/i.test(href) || href.startsWith("//")) {
      return '<a href="' + escQ(href) + '" target="_blank" rel="noopener">' + text + "</a>";
    }
    if (/^mailto:/i.test(href)) {
      return '<a href="' + escQ(href) + '">' + text + "</a>";
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
      return text;
    }
    const resolved = mdResolve(base, href);
    if (/\.md$/i.test(resolved)) {
      return '<a href="#' + escQ(resolved) + '" data-md="' + escQ(resolved) + '">' + text + "</a>";
    }
    return '<a href="' + escQ(href) + '">' + text + "</a>";
  }).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/~~([^~]+)~~/g, "<del>$1</del>").replace(/\*([^*]+)\*/g, "<em>$1</em>").replace(/(^|\W)_([^_]+)_/g, "$1<em>$2</em>");
  for (const rawLine of lines) {
    const line = rawLine;
    if (fence) {
      if (line.trim().startsWith("```")) {
        if (fence.lang === "mermaid") {
          html2 += renderMermaid(fence.buf.join("\n"));
        } else {
          html2 += "<pre><code>" + fence.buf.join("\n") + "\n</code></pre>";
        }
        fence = null;
      } else fence.buf.push(line);
      continue;
    }
    const fm = line.trim().match(/^```(\w*)/);
    if (fm) {
      closeList();
      flushQuote();
      flushTable();
      fence = { lang: fm[1] || "", buf: [] };
      continue;
    }
    if (/^\|.*\|$/.test(line.trim())) {
      closeList();
      flushQuote();
      tableBuf.push(line.trim());
      continue;
    }
    flushTable();
    const h = line.match(/^(#{1,6})\s+(.*)/);
    if (h) {
      closeList();
      flushQuote();
      html2 += "<h" + h[1].length + ">" + inline(h[2]) + "</h" + h[1].length + ">";
      continue;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      closeList();
      flushQuote();
      html2 += "<hr>";
      continue;
    }
    const q = line.match(/^&gt;\s?(.*)/);
    if (q) {
      closeList();
      quoteBuf.push(q[1]);
      continue;
    }
    flushQuote();
    const task = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)/);
    const ul = line.match(/^\s*[-*]\s+(.*)/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)/);
    if (task) {
      if (listType !== "ul") {
        closeList();
        html2 += "<ul>";
        listType = "ul";
      }
      html2 += '<li class="task"><input type="checkbox" disabled' + (task[1].trim() ? " checked" : "") + "> " + inline(task[2]) + "</li>";
      continue;
    }
    if (ul) {
      if (listType !== "ul") {
        closeList();
        html2 += "<ul>";
        listType = "ul";
      }
      html2 += "<li>" + inline(ul[1]) + "</li>";
      continue;
    }
    if (ol) {
      if (listType !== "ol") {
        closeList();
        html2 += "<ol>";
        listType = "ol";
      }
      html2 += "<li>" + inline(ol[1]) + "</li>";
      continue;
    }
    closeList();
    if (line.trim()) html2 += "<p>" + inline(line) + "</p>";
  }
  if (fence) {
    html2 += "<pre><code>" + fence.buf.join("\n") + "\n</code></pre>";
  }
  closeList();
  flushQuote();
  flushTable();
  return html2;
}
function renderMermaid(src) {
  try {
    const text = src.replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");
    const first = (text.trim().split("\n")[0] || "").trim();
    if (/^sequenceDiagram/.test(first)) {
      return mermaidSequence(text);
    }
    if (/^(graph|flowchart)\s/.test(first)) {
      return mermaidFlow(text);
    }
  } catch (e) {
  }
  return "<pre><code>" + escHtml(src) + '\n</code></pre><p class="dim">(diagram preview supports flowchart and sequence subsets)</p>';
}
function mermaidFlow(text) {
  const dirM = text.match(/^(?:graph|flowchart)\s+(TD|TB|LR|RL|BT)/m);
  const dir = dirM ? dirM[1] : "TD";
  const nodes = /* @__PURE__ */ new Map();
  const edges = [];
  const node = (id, label, shape) => {
    if (!nodes.has(id)) {
      nodes.set(id, { id, label: label || id, shape: shape || "rect" });
    } else if (label) {
      const n = nodes.get(id);
      n.label = label;
      if (shape) n.shape = shape;
    }
    return nodes.get(id);
  };
  const NODE_RE = /([A-Za-z0-9_]+)(?:\[\[([^\]]*)\]\]|\[([^\]]*)\]|\(([^)]*)\)|\{([^}]*)\}|\(\(([^)]*)\)\))?/g;
  const parseSide = (side) => {
    const ids = [];
    let m;
    NODE_RE.lastIndex = 0;
    const cleaned = side.replace(/"[^"]*"/g, (q) => q.slice(1, -1));
    while (m = NODE_RE.exec(cleaned)) {
      const shape = m[3] !== void 0 || m[2] !== void 0 ? "rect" : m[6] !== void 0 ? "circle" : m[5] !== void 0 ? "diamond" : m[4] !== void 0 ? "round" : null;
      const label = m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[6];
      node(m[1], label, shape);
      ids.push(m[1]);
    }
    return ids;
  };
  for (const rawStmt of text.split(/[;\n]/)) {
    const stmt = rawStmt.trim();
    if (!stmt || /^(graph|flowchart)\s/.test(stmt)) continue;
    if (/^(subgraph|end|classDef|class|style|linkStyle)\b/.test(stmt)) {
      continue;
    }
    const em = stmt.match(/^(.*?)\s*(-\.->|-->|---|--x|--o)\s*(?:\|([^|]*)\|)?\s*(.*)$/);
    if (em && (em[4] || /\|/.test(stmt))) {
      const left = parseSide(em[1].replace(/--\s*[^-]+$/, ""));
      const right = parseSide(em[4]);
      for (const a of left) {
        for (const b of right) {
          edges.push({
            a,
            b,
            label: em[3] || "",
            dashed: em[2].includes(".")
          });
        }
      }
    } else {
      parseSide(stmt);
    }
  }
  if (!nodes.size) throw new Error("no nodes");
  const level = new Map([...nodes.keys()].map((k) => [k, 0]));
  for (let i = 0; i < nodes.size; i++) {
    for (const e of edges) {
      if (level.get(e.b) <= level.get(e.a)) {
        level.set(e.b, level.get(e.a) + 1);
      }
    }
  }
  const byLevel = /* @__PURE__ */ new Map();
  for (const n of nodes.values()) {
    const l = level.get(n.id);
    if (!byLevel.has(l)) byLevel.set(l, []);
    byLevel.get(l).push(n);
  }
  const horiz = dir === "LR" || dir === "RL";
  const NW = 168, NH = 46, GX = 44, GY = 54;
  const pos = /* @__PURE__ */ new Map();
  let maxL = 0, maxPer = 0;
  for (const [l, group] of byLevel) {
    maxL = Math.max(maxL, l);
    maxPer = Math.max(maxPer, group.length);
    group.forEach((n, i) => {
      const along = l * (NW + GX), across = i * (NH + GY);
      pos.set(n.id, horiz ? { x: 16 + along, y: 16 + i * (NH + GY) } : { x: 16 + i * (NW + GX), y: 16 + l * (NH + GY) });
      if (horiz) pos.get(n.id).y = 16 + across * 0 + i * (NH + GY);
    });
  }
  const W = horiz ? 32 + (maxL + 1) * NW + maxL * GX : 32 + maxPer * NW + (maxPer - 1) * GX;
  const H = horiz ? 32 + maxPer * NH + (maxPer - 1) * GY : 32 + (maxL + 1) * NH + maxL * GY;
  const shapeSvg = (n) => {
    const p = pos.get(n.id);
    const cx = p.x + NW / 2, cy = p.y + NH / 2;
    const label = n.label.length > 26 ? n.label.slice(0, 25) + "\u2026" : n.label;
    const txt = '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" class="mtext">' + escHtml(label) + "</text>";
    if (n.shape === "diamond") {
      return '<polygon points="' + cx + "," + p.y + " " + (p.x + NW) + "," + cy + " " + cx + "," + (p.y + NH) + " " + p.x + "," + cy + '" class="mbox"/>' + txt;
    }
    if (n.shape === "circle") {
      return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + (NW / 2 - 16) + '" ry="' + NH / 2 + '" class="mbox"/>' + txt;
    }
    const rx = n.shape === "round" ? 20 : 5;
    return '<rect x="' + p.x + '" y="' + p.y + '" width="' + NW + '" height="' + NH + '" rx="' + rx + '" class="mbox"/>' + txt;
  };
  const edgeSvg = (e) => {
    const a = pos.get(e.a), b = pos.get(e.b);
    if (!a || !b) return "";
    const x1 = a.x + NW / 2, y1 = a.y + NH / 2;
    const x2 = b.x + NW / 2, y2 = b.y + NH / 2;
    let sx = x1, sy = y1, tx = x2, ty = y2;
    if (horiz) {
      sx = a.x + NW;
      tx = b.x;
      sy = y1;
      ty = y2;
    } else {
      sy = a.y + NH;
      ty = b.y;
    }
    const mid = horiz ? ' x="' + (sx + tx) / 2 + '" y="' + ((sy + ty) / 2 - 4) : ' x="' + ((sx + tx) / 2 + 5) + '" y="' + (sy + ty) / 2;
    return '<line x1="' + sx + '" y1="' + sy + '" x2="' + tx + '" y2="' + ty + '" class="medge"' + (e.dashed ? ' stroke-dasharray="5 4"' : "") + ' marker-end="url(#mArrow)"/>' + (e.label ? "<text" + mid + '" class="mlabel">' + escHtml(e.label) + "</text>" : "");
  };
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" class="mermaid-svg"><defs><marker id="mArrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6" fill="none" stroke="#7ee2a0" stroke-width="1.4"/></marker></defs><style>.mbox{fill:#171a21;stroke:#7ee2a0;stroke-width:1.4}.medge{stroke:#7ee2a0;stroke-width:1.4}.mtext{fill:#e6e8f0;font:13px ui-monospace,monospace}.mlabel{fill:#9a9fb0;font:11px ui-monospace,monospace}</style>' + edges.map(edgeSvg).join("") + [...nodes.values()].map(shapeSvg).join("") + "</svg>";
}
function mermaidSequence(text) {
  const actors = [];
  const seen = /* @__PURE__ */ new Set();
  const msgs = [];
  const actor = (a) => {
    if (!seen.has(a)) {
      seen.add(a);
      actors.push(a);
    }
  };
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    const pm = line.match(/^participant\s+(\w+)(?:\s+as\s+(.+))?$/);
    if (pm) {
      actor(pm[2] || pm[1]);
      continue;
    }
    const mm = line.match(/^(\w+)\s*(--?>>|--?>)\s*(\w+)\s*:\s*(.*)$/);
    if (mm) {
      actor(mm[1]);
      actor(mm[3]);
      msgs.push({
        a: mm[1],
        b: mm[3],
        text: mm[4],
        dashed: mm[2].startsWith("--")
      });
    }
  }
  if (!actors.length) throw new Error("no actors");
  const AW = 150, GAP = 60, TOP = 56, STEP = 36;
  const W = 32 + actors.length * AW + (actors.length - 1) * GAP;
  const H = TOP + msgs.length * STEP + 30;
  const cx = (a) => 16 + actors.indexOf(a) * (AW + GAP) + AW / 2;
  let out = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" class="mermaid-svg"><defs><marker id="mArrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6" fill="none" stroke="#7ee2a0" stroke-width="1.4"/></marker></defs><style>.mbox{fill:#171a21;stroke:#7ee2a0;stroke-width:1.4}.medge{stroke:#7ee2a0;stroke-width:1.4}.mtext{fill:#e6e8f0;font:13px ui-monospace,monospace}.mlabel{fill:#9a9fb0;font:11px ui-monospace,monospace}.mlife{stroke:#3a3f4d;stroke-dasharray:4 4}</style>';
  for (const a of actors) {
    out += '<line x1="' + cx(a) + '" y1="44" x2="' + cx(a) + '" y2="' + (H - 8) + '" class="mlife"/><rect x="' + (cx(a) - AW / 2) + '" y="8" width="' + AW + '" height="36" rx="5" class="mbox"/><text x="' + cx(a) + '" y="30" text-anchor="middle" class="mtext">' + escHtml(a) + "</text>";
  }
  msgs.forEach((m, i) => {
    const y = TOP + i * STEP;
    out += '<line x1="' + cx(m.a) + '" y1="' + y + '" x2="' + cx(m.b) + '" y2="' + y + '" class="medge"' + (m.dashed ? ' stroke-dasharray="5 4"' : "") + ' marker-end="url(#mArrow)"/><text x="' + (cx(m.a) + cx(m.b)) / 2 + '" y="' + (y - 5) + '" text-anchor="middle" class="mlabel">' + escHtml(m.text) + "</text>";
  });
  return out + "</svg>";
}
window.__ghostMd = renderMarkdown;
window.__ghostMermaid = renderMermaid;
var mdLivePath = null;
var mdLiveTimer = null;
view.dom.addEventListener("input", () => {
  if (!mdLivePath || $("previewPanel").classList.contains("hidden")) {
    return;
  }
  if (currentFile !== mdLivePath) return;
  clearTimeout(mdLiveTimer);
  mdLiveTimer = setTimeout(() => {
    $("previewBody").innerHTML = renderMarkdown(
      view.state.doc.toString(),
      mdDir(mdLivePath)
    );
  }, 350);
});
$("previewBody").addEventListener("click", async (e) => {
  const a = e.target.closest("a[data-md]");
  if (!a) return;
  e.preventDefault();
  const target = a.getAttribute("data-md");
  await openFile(target);
  if (currentFile === target) $("toolPreview").click();
});
$("previewClose").addEventListener("click", () => {
  mdLivePath = null;
});
var DOCS_SITE_CSS = "body{margin:0;font-family:system-ui,sans-serif;background:#101116;color:#e6e8f0;display:flex}nav{position:sticky;top:0;height:100vh;overflow:auto;padding:18px;background:#17181f;min-width:200px}nav a{display:block;color:#9fe8bb;text-decoration:none;padding:4px 0;font-size:13px}main{padding:24px 32px;max-width:820px}section{margin-bottom:56px}table{border-collapse:collapse}th,td{border:1px solid #2e3038;padding:5px 10px}pre{background:#17181f;padding:12px;overflow:auto;border-radius:6px}code{font-family:ui-monospace,monospace}blockquote{border-left:3px solid #7ee2a0;margin:0;padding-left:14px;color:#b9bdd0}img{max-width:100%}a{color:#9fe8bb}";
async function exportDocsSite() {
  const r = await fetch("/api/files");
  const d = await r.json();
  const mds = (d.files || []).filter((f) => f.type === "file" && /\.md$/i.test(f.path)).map((f) => f.path).sort();
  if (!mds.length) {
    alert("No Markdown files in this workspace.");
    return;
  }
  const slug = (p) => p.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const slugOf = new Map(mds.map((p) => [p, slug(p)]));
  const nav = [];
  const sections = [];
  for (const p of mds) {
    const fr = await fetch("/api/file?path=" + encodeURIComponent(p));
    const fd = await fr.json();
    if (fd.error) continue;
    let html2 = renderMarkdown(fd.content || "", mdDir(p));
    html2 = html2.replace(/href="#([^"]+)"/g, (m, target) => slugOf.has(target) ? 'href="#' + slugOf.get(target) + '"' : m);
    nav.push('<a href="#' + slug(p) + '">' + escHtml(p) + "</a>");
    sections.push('<section id="' + slug(p) + '">' + html2 + "</section>");
  }
  const site = '<!doctype html>\n<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Project docs</title><style>' + DOCS_SITE_CSS + "</style></head><body><nav>" + nav.join("") + "</nav><main>" + sections.join("\n") + "</main></body></html>";
  const wr = await fetch("/api/file", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: "docs-site.html", content: site })
  });
  const wd = await wr.json();
  if (wd.error) {
    alert(wd.error);
    return;
  }
  addMsg("SYSTEM", "\u{1F4C4} Exported " + sections.length + " doc page(s) to docs-site.html in the workspace root. It is a single self-contained file: open it anywhere.");
}
$("toolDocs").onclick = () => {
  hideTools();
  exportDocsSite();
};
$("toolPreview").onclick = async () => {
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  hideTools();
  $("previewTitle").textContent = "Preview: " + currentFile;
  const body = $("previewBody");
  const ext = (currentFile.split(".").pop() || "").toLowerCase();
  if (["png", "jpg", "jpeg", "gif", "svg", "webp", "bmp", "ico"].includes(ext)) {
    body.innerHTML = "";
    const img = document.createElement("img");
    img.src = "/api/raw?path=" + encodeURIComponent(currentFile);
    img.alt = currentFile;
    body.appendChild(img);
  } else {
    const r = await fetch("/api/file?path=" + encodeURIComponent(currentFile));
    const d = await r.json();
    if (d.error) {
      alert(d.error);
      return;
    }
    if (ext === "md" || ext === "markdown") {
      mdLivePath = currentFile;
      body.innerHTML = renderMarkdown(
        view.state.doc.toString(),
        mdDir(currentFile)
      );
    } else {
      body.innerHTML = "";
      const pre = document.createElement("pre");
      pre.textContent = d.content;
      body.appendChild(pre);
    }
  }
  $("previewPanel").classList.remove("hidden");
};
$("previewClose").onclick = () => $("previewPanel").classList.add("hidden");
$("toolCheck").onclick = async () => {
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  if (dirty) await saveFile();
  hideTools();
  $("runPane").classList.remove("hidden");
  $("runTitle").textContent = "Checking " + currentFile + " \u2026";
  $("runOut").textContent = "";
  const d = await postJson("/api/check", { path: currentFile });
  if (d.error) {
    $("runTitle").textContent = "Check unavailable";
    $("runOut").textContent = d.error;
    return;
  }
  if (d.ok === null) {
    $("runTitle").textContent = "Check: no checker for this file type";
    $("runOut").textContent = d.output;
    return;
  }
  $("runTitle").textContent = (d.ok ? "\u2713 Syntax OK \xB7 " : "\u2717 Syntax problem \xB7 ") + currentFile;
  $("runOut").textContent = d.output;
  const chkContent = view.state.doc.toString();
  if (d.ok === false) {
    const banner = emBannerFor(
      d.output || "",
      currentFile,
      chkContent
    );
    if (banner) $("runOut").textContent = banner + $("runOut").textContent;
  } else if (d.ok === true) {
    emRecordClean(currentFile, chkContent);
  }
};
$("toolDup").onclick = async () => {
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  hideTools();
  const dot2 = currentFile.lastIndexOf(".");
  const slash = currentFile.lastIndexOf("/");
  const suggestion = dot2 > slash ? currentFile.slice(0, dot2) + "-copy" + currentFile.slice(dot2) : currentFile + "-copy";
  const name = prompt("Duplicate as:", suggestion);
  if (!name) return;
  const r = await fetch("/api/file?path=" + encodeURIComponent(currentFile));
  const d = await r.json();
  if (d.error) {
    alert(d.error);
    return;
  }
  const s = await postJson("/api/file", {
    path: name,
    content: d.content
  });
  if (s.error) {
    alert(s.error);
    return;
  }
  await loadFiles();
  openFile(name);
};
var snippets2 = [];
try {
  snippets2 = JSON.parse(localStorage.getItem("ghostide-snippets") || "[]");
} catch (e) {
  snippets2 = [];
}
function persistSnippets() {
  try {
    localStorage.setItem("ghostide-snippets", JSON.stringify(snippets2));
  } catch (e) {
  }
}
function renderSnips() {
  const list = $("snipList");
  list.innerHTML = "";
  if (!snippets2.length) {
    list.innerHTML = '<div class="dim">No snippets yet.</div>';
    return;
  }
  snippets2.forEach((sn, i) => {
    const row = document.createElement("div");
    row.className = "snipRow";
    const label = document.createElement("span");
    label.textContent = sn.name;
    label.title = "Insert at cursor";
    label.onclick = () => {
      const sel = view.state.selection.main;
      if (sn.body.includes("${")) {
        try {
          snippet(sn.body)(view, null, sel.from, sel.to);
          view.focus();
          $("snipPanel").classList.add("hidden");
          return;
        } catch (e) {
        }
      }
      view.dispatch({
        changes: {
          from: sel.from,
          to: sel.to,
          insert: sn.body
        },
        selection: { anchor: sel.from + sn.body.length }
      });
      view.focus();
      $("snipPanel").classList.add("hidden");
    };
    const del = document.createElement("button");
    del.textContent = "\u2715";
    del.setAttribute("aria-label", "Delete this snippet");
    del.title = "Delete this snippet";
    del.onclick = () => {
      snippets2.splice(i, 1);
      persistSnippets();
      renderSnips();
    };
    row.appendChild(label);
    row.appendChild(del);
    list.appendChild(row);
  });
}
$("toolSnippets").onclick = () => {
  hideTools();
  renderSnips();
  $("snipPanel").classList.remove("hidden");
};
$("snipClose").onclick = () => $("snipPanel").classList.add("hidden");
$("snipAdd").onclick = () => {
  const sel = view.state.selection.main;
  const body = sel.empty ? view.state.doc.toString() : view.state.doc.sliceString(sel.from, sel.to);
  if (!body.trim()) {
    alert("Nothing to save - open a file first.");
    return;
  }
  const name = $("snipName").value.trim() || "snippet " + (snippets2.length + 1);
  snippets2.push({ name, body });
  persistSnippets();
  $("snipName").value = "";
  renderSnips();
};
$("toolTodos").onclick = async () => {
  hideTools();
  $("todoTitle").textContent = "TODO / FIXME";
  const box = $("todoResults");
  box.textContent = "scanning\u2026";
  $("todoPanel").classList.remove("hidden");
  const r = await fetch("/api/todos");
  const d = await r.json();
  if (d.error) {
    box.textContent = d.error;
    return;
  }
  box.innerHTML = "";
  if (!d.todos.length) {
    box.textContent = "No TODO / FIXME / XXX / HACK markers. Clean!";
    return;
  }
  for (const t of d.todos) {
    const row = document.createElement("div");
    row.className = "todoRow";
    const b = document.createElement("b");
    b.textContent = t.kind;
    row.appendChild(b);
    row.appendChild(document.createTextNode(
      " " + t.path + ":" + t.line + "  " + t.text
    ));
    row.title = t.text;
    row.onclick = async () => {
      await openFile(t.path);
      jumpToLine(t.line);
    };
    box.appendChild(row);
  }
};
$("todoClose").onclick = () => $("todoPanel").classList.add("hidden");
$("toolStats").onclick = async () => {
  const out = $("statsOut");
  out.textContent = "counting\u2026";
  const r = await fetch("/api/stats");
  const d = await r.json();
  if (d.error) {
    out.textContent = d.error;
    return;
  }
  const exts = Object.entries(d.byExt).sort((a, b) => b[1].lines - a[1].lines).slice(0, 6).map(([e, s]) => e + ": " + s.files + " files, " + s.lines.toLocaleString() + " lines").join("\n");
  out.textContent = d.files + " files \xB7 " + d.lines.toLocaleString() + " lines \xB7 " + (d.bytes / 1048576).toFixed(2) + " MB\n" + exts;
};
$("toolSlice").onclick = async () => {
  hideTools();
  const mode = $("ctxMode").value === "file" ? "signatures" : $("ctxMode").value;
  const d = await postJson("/api/context", {
    mode,
    budget: sliceBudget()
  });
  if (d.error) {
    alert(d.error);
    return;
  }
  if (d.over) {
    alert("Slice is ~" + d.tokens + " tokens - over budget, not saved.");
    return;
  }
  const content = "# GhostIDE project slice (" + d.mode + ")\n<!-- " + d.tokens + " of ~" + d.originalTokens + " tokens \xB7 " + d.files + " files \xB7 saved from the Tools panel -->\n\n" + d.text;
  const s = await postJson("/api/file", {
    path: ".ghostide-context.md",
    content
  });
  if (s.error) {
    alert(s.error);
    return;
  }
  await loadFiles();
  alert("Saved .ghostide-context.md (" + d.tokens.toLocaleString() + " tokens, " + d.files + " files).");
};
var termHistory = (() => {
  try {
    return JSON.parse(localStorage.getItem(
      "ghostide.termHistory"
    ) || "[]");
  } catch (e) {
    return [];
  }
})();
function noteTermHistory(cmd2) {
  termHistory.unshift(cmd2);
  while (termHistory.length > 50) termHistory.pop();
  try {
    localStorage.setItem(
      "ghostide.termHistory",
      JSON.stringify(termHistory)
    );
  } catch (e) {
  }
}
var termIdx = -1;
var termMode = "shell";
function openTermPane(mode) {
  hideTools();
  termMode = mode;
  $("termPane").classList.remove("hidden");
  const rf = $("termRunFile");
  if (rf) rf.style.display = mode === "repl" ? "" : "none";
  if (mode === "repl") {
    $("termTitle").textContent = "Python REPL \xB7 session stays alive between lines";
    $("termCwd").textContent = "";
    $("termPrompt").textContent = ">>>";
    $("termCmd").placeholder = "python line, Enter to run (blank line ends a block)";
    postJson("/api/repl", { input: "" }).then((d) => {
      if (d.output) {
        const out = $("termOut");
        out.textContent += d.output;
        out.scrollTop = out.scrollHeight;
      }
    });
  } else {
    $("termTitle").textContent = "Terminal \xB7 workspace folder \xB7 local shell (unsandboxed)";
    $("termPrompt").textContent = "$";
    $("termCmd").placeholder = "type a command, Enter to run (\u2191/\u2193 for history)";
  }
  $("termCmd").focus();
}
$("toolTerminal").onclick = () => openTermPane("shell");
$("toolRepl").onclick = () => openTermPane("repl");
$("termClose").onclick = () => $("termPane").classList.add("hidden");
$("termReset").onclick = async () => {
  await postJson(termMode === "repl" ? "/api/repl/reset" : "/api/terminal/reset", {});
  const out = $("termOut");
  out.textContent += "(session reset)\n";
  if (termMode === "repl") openTermPane("repl");
};
async function runTerm() {
  const input = $("termCmd");
  const cmd2 = input.value;
  const out = $("termOut");
  if (termMode === "repl") {
    input.value = "";
    if (cmd2.trim()) noteTermHistory(cmd2);
    termIdx = -1;
    out.textContent += cmd2 + "\n";
    const d2 = await postJson("/api/repl", { input: cmd2 });
    if (d2.error) out.textContent += d2.error + "\n";
    else out.textContent += d2.output || "";
    out.scrollTop = out.scrollHeight;
    return;
  }
  if (!cmd2.trim()) return;
  noteTermHistory(cmd2);
  termIdx = -1;
  input.value = "";
  out.textContent += "$ " + cmd2 + "\n";
  out.scrollTop = out.scrollHeight;
  const d = await postJson("/api/terminal", { command: cmd2 });
  if (d.error) {
    out.textContent += d.error + "\n";
  } else {
    out.textContent += (d.stdout || "") + (d.stderr || "") + "[exit " + d.code + " \xB7 " + d.ms + " ms]\n";
    if (d.cwd) $("termCwd").textContent = "\xB7 " + d.cwd;
  }
  out.scrollTop = out.scrollHeight;
}
$("termCmd").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    runTerm();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    if (termIdx < termHistory.length - 1) {
      termIdx++;
      $("termCmd").value = termHistory[termIdx];
    }
  } else if (e.key === "ArrowDown") {
    e.preventDefault();
    termIdx = Math.max(-1, termIdx - 1);
    $("termCmd").value = termIdx >= 0 ? termHistory[termIdx] : "";
  }
});
$("toolFindFile").onclick = () => {
  hideTools();
  openSearchPanel(view);
  view.focus();
};
$("toolFold").onclick = () => {
  hideTools();
  foldAll(view);
};
$("toolUnfold").onclick = () => {
  hideTools();
  unfoldAll(view);
};
function transformDoc(fn) {
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  hideTools();
  const doc = view.state.doc.toString();
  const out = fn(doc);
  if (out === doc) {
    alert("Nothing changed.");
    return;
  }
  accepting = true;
  view.dispatch({ changes: {
    from: 0,
    to: view.state.doc.length,
    insert: out
  } });
  accepting = false;
  view.focus();
}
$("toolSort").onclick = () => transformDoc((d) => d.split("\n").sort().join("\n"));
$("toolDedupe").onclick = () => transformDoc((d) => [...new Set(d.split("\n"))].join("\n"));
$("toolTrim").onclick = () => transformDoc((d) => d.split("\n").map((l) => l.replace(/\s+$/, "")).join("\n"));
$("toolCase").onclick = () => {
  hideTools();
  const sel = view.state.selection.main;
  if (sel.empty) {
    alert("Select some text first.");
    return;
  }
  const text = view.state.doc.sliceString(sel.from, sel.to);
  const out = text === text.toUpperCase() ? text.toLowerCase() : text.toUpperCase();
  accepting = true;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: out },
    selection: {
      anchor: sel.from,
      head: sel.from + out.length
    }
  });
  accepting = false;
  view.focus();
};
$("toolRegen").onclick = () => {
  hideTools();
  if (chatAbort) {
    alert("Wait for the current answer to finish.");
    return;
  }
  if (history2.length && history2[history2.length - 1].role === "assistant")
    history2.pop();
  let idx = -1;
  for (let i = history2.length - 1; i >= 0; i--) {
    if (history2[i].role === "user") {
      idx = i;
      break;
    }
  }
  if (idx < 0) {
    alert("Nothing to regenerate yet.");
    return;
  }
  const lastUser = history2[idx];
  history2.splice(idx, 1);
  saveHistory();
  loadHistory();
  $("chatText").value = lastUser.content;
  sendChat();
};
$("toolExportChat").onclick = () => exportChatAs("md");
$("toolZip").onclick = async () => {
  hideTools();
  try {
    const r = await fetch("/api/export-zip");
    const ct = r.headers.get("Content-Type") || "";
    if (ct.includes("application/json")) {
      const d = await r.json();
      alert(d.error || "Zip export unavailable here.");
      return;
    }
    const blob = await r.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ghostide-workspace.zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
  } catch (e) {
    alert("Zip export failed: " + e);
  }
};
async function collectChat(messages, maxTokens) {
  const r = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages,
      temperature: 0.3,
      max_tokens: maxTokens || 1024
    })
  });
  const text = await r.text();
  let out = "";
  for (const line of text.split("\n")) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (data === "[DONE]") break;
    try {
      const j = JSON.parse(data);
      out += j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content || "";
    } catch (e) {
    }
  }
  return out;
}
async function formatCurrentFile() {
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  if (dirty) {
    alert("Save first - the formatter works on the saved file.");
    return;
  }
  const d = await postJson("/api/format", { path: currentFile });
  if (d.error) {
    alert(d.error);
    return;
  }
  if (!d.formatted) {
    const res = ghostFormatText(
      currentFile,
      view.state.doc.toString(),
      settings.indent
    );
    if (!res.ok) {
      alert(res.reason || d.reason || "No formatter available for this file.");
      return;
    }
    if (res.text === view.state.doc.toString()) {
      setSaveState("already formatted \u2713 " + BUILTIN_FORMAT_TOOL);
      return;
    }
    accepting = true;
    view.dispatch({ changes: {
      from: 0,
      to: view.state.doc.length,
      insert: res.text
    } });
    accepting = false;
    await fetch("/api/file", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: currentFile,
        content: res.text
      })
    });
    setSaveState("formatted \u2713 " + BUILTIN_FORMAT_TOOL + " " + (/* @__PURE__ */ new Date()).toLocaleTimeString());
    return;
  }
  const r = await fetch("/api/file?path=" + encodeURIComponent(currentFile));
  const fd = await r.json();
  if (!fd.error && fd.content !== view.state.doc.toString()) {
    accepting = true;
    view.dispatch({ changes: {
      from: 0,
      to: view.state.doc.length,
      insert: fd.content
    } });
    accepting = false;
    setSaveState("formatted \u2713 " + (d.tool || "external tool") + " " + (/* @__PURE__ */ new Date()).toLocaleTimeString());
  }
}
async function runProblems() {
  hideTools();
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  $("todoTitle").textContent = "Problems: " + currentFile;
  const box = $("todoResults");
  box.innerHTML = '<div class="dim">Checking\u2026</div>';
  $("todoPanel").classList.remove("hidden");
  const d = await postJson("/api/check", { path: currentFile });
  box.innerHTML = "";
  if (d.error) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = d.error;
    box.appendChild(el);
    return;
  }
  if (d.ok === null || d.ok === void 0) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = d.output || "No checker available.";
    box.appendChild(el);
    return;
  }
  if (d.ok) {
    const el = document.createElement("div");
    el.className = "findRow";
    el.textContent = "\u2713 No problems found";
    box.appendChild(el);
    return;
  }
  const row = document.createElement("div");
  row.className = "findRow";
  row.textContent = "\u2716 " + (d.line ? "Line " + d.line + " \u2014 " : "") + (d.message || "syntax error");
  row.onclick = () => {
    if (d.line) jumpToLine(d.line);
  };
  box.appendChild(row);
  const fix = document.createElement("div");
  fix.className = "findRow";
  fix.textContent = "\u2728 Fix with AI";
  fix.onclick = () => {
    if (!modelUp) {
      alert("Start the model first.");
      return;
    }
    $("todoPanel").classList.add("hidden");
    inlineTarget = { from: 0, to: view.state.doc.length };
    $("inlineAiInput").value = "Fix this problem: " + (d.message || "syntax error") + (d.line ? " (line " + d.line + ")" : "");
    runInlineAi();
  };
  box.appendChild(fix);
  if (d.output) {
    const pre = document.createElement("pre");
    pre.className = "dim";
    pre.style.whiteSpace = "pre-wrap";
    pre.textContent = d.output;
    box.appendChild(pre);
  }
}
$("toolCheck").onclick = runProblems;
async function refreshTodoChip() {
  try {
    const r = await fetch("/api/todos");
    const d = await r.json();
    const n = (d.todos || []).length;
    const chip = $("todoChip");
    chip.textContent = "TODO " + n;
    chip.classList.toggle("hidden", n === 0);
  } catch (e) {
  }
}
$("todoChip").onclick = () => $("toolTodos").click();
$("gitAiMsg").onclick = async () => {
  const btn = $("gitAiMsg");
  if (!modelUp) {
    alert("Start the model first.");
    return;
  }
  btn.disabled = true;
  btn.textContent = "\u2728 \u2026";
  try {
    const r = await fetch("/api/git/diff-all");
    const d = await r.json();
    if (d.error) {
      alert(d.error);
      return;
    }
    if (!d.diff || !d.diff.trim()) {
      alert("No changes to describe yet.");
      return;
    }
    const msg = await collectChat([
      { role: "system", content: "You write git commit messages. Reply with ONE short commit message line only - no quotes, no explanation." },
      { role: "user", content: "Write a commit message for this diff:\n\n" + d.diff.slice(0, 6e3) }
    ], 60);
    const clean = msg.trim().split("\n")[0].replace(/^["'`]+|["'`]+$/g, "");
    if (clean) $("commitMsg").value = clean;
    else alert("Ghost did not suggest a message.");
  } catch (e) {
    alert("AI message failed: " + e);
  } finally {
    btn.disabled = false;
    btn.textContent = "\u2728 AI";
  }
};
var inlineTarget = null;
var inlineResult = "";
function startInlineAi() {
  hideTools();
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  if (!modelUp) {
    alert("Start the model first.");
    return;
  }
  const sel = view.state.selection.main;
  inlineTarget = sel.empty ? { from: 0, to: view.state.doc.length } : { from: sel.from, to: sel.to };
  $("inlineAiInput").value = "";
  $("inlineAiReview").classList.add("hidden");
  $("inlineAiBar").classList.remove("hidden");
  $("inlineAiInput").focus();
}
$("aiInline").onclick = startInlineAi;
$("inlineAiClose").onclick = () => $("inlineAiBar").classList.add("hidden");
async function runInlineAi() {
  const instr = $("inlineAiInput").value.trim();
  if (!instr || !inlineTarget) return;
  const code = view.state.doc.sliceString(
    inlineTarget.from,
    inlineTarget.to
  );
  $("inlineAiBar").classList.add("hidden");
  $("inlineAiOut").textContent = "Ghost is rewriting\u2026";
  $("inlineAiApply").disabled = true;
  $("inlineAiReview").classList.remove("hidden");
  try {
    let out = await collectChat([
      { role: "system", content: BEHAVIOR.systemPrompt },
      { role: "user", content: "Rewrite the code below following this instruction. Reply with ONLY the rewritten code - no explanations, no markdown fences.\n\nInstruction: " + instr + "\n\nCode:\n" + code }
    ], 1024);
    out = (out || "").trim();
    const fence = out.match(/^```\w*\n([\s\S]*?)```$/);
    if (fence) out = fence[1];
    inlineResult = out;
    $("inlineAiOut").textContent = out || "(empty reply)";
    $("inlineAiApply").disabled = !out;
  } catch (e) {
    $("inlineAiOut").textContent = "Failed: " + e;
  }
}
$("inlineAiGo").onclick = runInlineAi;
$("inlineAiInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") runInlineAi();
  if (e.key === "Escape") $("inlineAiBar").classList.add("hidden");
});
$("inlineAiApply").onclick = () => {
  if (!inlineTarget) return;
  const to = Math.min(inlineTarget.to, view.state.doc.length);
  const from = Math.min(inlineTarget.from, to);
  accepting = true;
  view.dispatch({
    changes: { from, to, insert: inlineResult },
    selection: { anchor: from }
  });
  accepting = false;
  $("inlineAiReview").classList.add("hidden");
  inlineTarget = null;
  view.focus();
};
$("inlineAiDiscard").onclick = () => {
  $("inlineAiReview").classList.add("hidden");
  inlineTarget = null;
};
var COMMANDS = [
  { title: "Open file by name\u2026", run: () => openQuick("open") },
  { title: "Open file in split pane\u2026", run: () => openQuick("split") },
  { title: "Save file", run: () => saveFile() },
  { title: "Format document", run: () => formatCurrentFile() },
  { title: "AI: edit selection with a prompt\u2026", run: () => startInlineAi() },
  { title: "AI: explain selection or file", run: () => $("aiExplain").click() },
  { title: "AI: find + fix bugs", run: () => $("aiFix").click() },
  { title: "AI: write tests", run: () => $("aiTests").click() },
  { title: "AI: add docstrings", run: () => $("aiDoc").click() },
  { title: "Check syntax (Problems)", run: () => runProblems() },
  { title: "Preview file", run: () => $("toolPreview").click() },
  { title: "Find in file", run: () => $("toolFindFile").click() },
  { title: "Find in project", run: () => $("findBtn").click() },
  { title: "Go to line", run: () => $("toolGoto").click() },
  { title: "Outline (functions and classes)", run: () => $("toolOutline").click() },
  { title: "Go to symbol\u2026", run: () => openSymbols() },
  { title: "Go to definition", run: () => $("toolDef").click() },
  { title: "Find all references", run: () => $("toolRefs").click() },
  { title: "Extract function\u2026", run: () => $("toolExtractFn").click() },
  { title: "Extract variable\u2026", run: () => $("toolExtractVar").click() },
  { title: "Inline variable", run: () => $("toolInline").click() },
  { title: "Rename symbol\u2026", run: () => $("toolRename").click() },
  { title: "Repo map", run: () => $("toolRepoMap").click() },
  { title: "Run tests", run: () => $("toolTests").click() },
  { title: "Debug this file", run: () => $("toolDebug").click() },
  { title: "Fix my tests (AI)", run: () => $("toolFix").click() },
  { title: "New project from template", run: () => $("toolTemplates").click() },
  { title: "Pair mode", run: () => $("toolPair").click() },
  { title: "LAN sync", run: () => $("toolSync").click() },
  { title: "Dependency health", run: () => $("toolDepHealth").click() },
  { title: "Review changes (pre-commit)", run: () => $("gitReview").click() },
  { title: "Context lab", run: () => $("toolContext").click() },
  { title: "Reference docs", run: () => $("toolRefdocs").click() },
  { title: "Macros", run: () => $("toolMacros").click() },
  { title: "Verify pipeline", run: () => $("toolVerify").click() },
  { title: "Approve queue", run: () => $("toolApprove").click() },
  { title: "Ecosystem board", run: () => $("toolBoard").click() },
  { title: "Ecosystem tools", run: () => $("toolEco").click() },
  { title: "MCP servers", run: () => $("toolMcp").click() },
  { title: "Restart MCP sessions", run: async () => {
    await postJson("/api/mcp/restart", {});
    openMcpPanel();
  } },
  { title: "View data packs", run: () => openPackListPanel() },
  { title: "Session replay", run: () => $("toolReplay").click() },
  { title: "Task records", run: () => $("toolTasks").click() },
  { title: "Desktop supervision", run: () => $("toolSupervision").click() },
  { title: "Recipes shelf", run: () => $("toolRecipes").click() },
  { title: "Leads", run: () => $("toolLeads").click() },
  { title: "QuoteShot", run: () => $("toolQuote").click() },
  { title: "Big-screen mode", run: () => $("toolBigscreen").click() },
  { title: "Keyboard shortcuts", run: () => $("toolKeys").click() },
  { title: "Export app state", run: () => $("toolStateExport").click() },
  { title: "Import app state", run: () => $("toolStateImport").click() },
  { title: "Toggle completion ping", run: () => $("toolNotify").click() },
  { title: "Registry", run: () => $("toolRegistry").click() },
  { title: "Classroom view", run: () => $("toolClassroom").click() },
  { title: "Take the tour", run: () => $("toolTour").click() },
  { title: "What's new", run: () => $("toolChangelog").click() },
  /* Cycle 5 I14/I15: this cycle's Settings and Files
     actions join the palette, like the older ones. */
  { title: "Toggle file tree order", run: () => {
    const b = $("treeSortBtn");
    if (b) b.click();
  } },
  { title: "Copy settings JSON", run: () => {
    const b = $("setCopySettings");
    if (b) b.click();
  } },
  { title: "Add cursor on selected lines", run: () => cursorsOnSelectedLines(view) },
  { title: "Select all occurrences", run: () => selectAllOccurrences(view) },
  { title: "Encrypted backup", run: () => $("toolBackup").click() },
  { title: "API client", run: () => $("toolApi").click() },
  { title: "Export docs site", run: () => $("toolDocs").click() },
  { title: "Asset browser", run: () => $("toolAssets").click() },
  { title: "Local history (previous versions)", run: () => $("toolHistory").click() },
  { title: "Check whole project (Problems)", run: () => $("toolCheckAll").click() },
  { title: "Reopen closed tab", run: () => {
    const p = closedStack.pop();
    if (p) openFile(p);
    else alert("No closed tab to reopen.");
  } },
  { title: "Bookmarks", run: () => {
    hideTools();
    renderBookmarks();
  } },
  { title: "Toggle focus mode (hide side panels)", run: () => toggleZen() },
  { title: "TODO / FIXME scan", run: () => $("toolTodos").click() },
  { title: "Project stats", run: () => $("toolStats").click() },
  { title: "Terminal", run: () => $("toolTerminal").click() },
  { title: "Python REPL", run: () => $("toolRepl").click() },
  { title: "Snippets", run: () => $("toolSnippets").click() },
  { title: "Regenerate chat answer", run: () => $("toolRegen").click() },
  { title: "Export chat as file", run: () => $("toolExportChat").click() },
  { title: "Download workspace (.zip)", run: () => $("toolZip").click() },
  { title: "Close split pane", run: () => $("splitClose").click() },
  { title: "Toggle word wrap", run: () => {
    const c = $("setWrap");
    c.checked = !c.checked;
    c.onchange({ target: c });
  } },
  { title: "Toggle autocomplete", run: () => {
    const c = $("setAuto");
    c.checked = !c.checked;
    c.onchange({ target: c });
  } },
  { title: "Settings", run: () => $("settingsBtn").click() },
  { title: "Tools panel", run: () => $("toolsBtn").click() }
];
$("toolPalette").onclick = () => {
  hideTools();
  openQuick("command");
};
refreshTodoChip();
function toggleZen() {
  document.body.classList.toggle("zen");
}
$("zenBtn").onclick = toggleZen;
async function openSymbols() {
  hideTools();
  quickMode = "symbol";
  quickSymbols = currentFile ? extractSymbols(view.state.doc.toString()).map((s) => ({
    name: s.name,
    line: s.line,
    path: currentFile,
    kind: s.kind || ""
  })) : [];
  $("quickInput").placeholder = "Go to symbol in workspace\u2026 (Esc closes)";
  $("quickInput").value = "";
  renderQuick("");
  $("quickPanel").classList.remove("hidden");
  $("quickInput").focus();
  try {
    const r = await fetch("/api/symbols");
    const d = await r.json();
    if (d.symbols && d.symbols.length) {
      quickSymbols = d.symbols;
      renderQuick($("quickInput").value);
    }
  } catch (e) {
  }
}
$("toolSymbols").onclick = openSymbols;
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") {
    e.preventDefault();
    if ($("quickPanel").classList.contains("hidden")) openSymbols();
    else closeQuick();
  }
});
$("mentionBtn").onclick = () => openQuick("mention");
function loadBookmarks() {
  try {
    return JSON.parse(
      localStorage.getItem("ghostide-bookmarks") || "{}"
    );
  } catch (e) {
    return {};
  }
}
function saveBookmarks(b) {
  try {
    localStorage.setItem("ghostide-bookmarks", JSON.stringify(b));
  } catch (e) {
  }
}
function renderBookmarks() {
  $("todoTitle").textContent = "Bookmarks";
  const box = $("todoResults");
  box.innerHTML = "";
  $("todoPanel").classList.remove("hidden");
  if (currentFile) {
    const ln = view.state.doc.lineAt(
      view.state.selection.main.head
    ).number;
    const has = (loadBookmarks()[currentFile] || []).includes(ln);
    const t = document.createElement("div");
    t.className = "findRow";
    t.textContent = (has ? "\u2715 Remove bookmark at" : "\u{1F516} Bookmark") + " \u2014 " + currentFile + " line " + ln;
    t.onclick = () => {
      const bb = loadBookmarks();
      const arr = bb[currentFile] || [];
      const i = arr.indexOf(ln);
      if (i >= 0) arr.splice(i, 1);
      else arr.push(ln);
      arr.sort((a, b2) => a - b2);
      if (arr.length) bb[currentFile] = arr;
      else delete bb[currentFile];
      saveBookmarks(bb);
      renderBookmarks();
    };
    box.appendChild(t);
  }
  const b = loadBookmarks();
  let any = false;
  for (const path of Object.keys(b).sort()) {
    for (const line of b[path]) {
      any = true;
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = "\u{1F516} " + path + " \xB7 line " + line;
      row.onclick = async () => {
        $("todoPanel").classList.add("hidden");
        await openFile(path);
        jumpToLine(line);
      };
      box.appendChild(row);
    }
  }
  if (!any)
    box.insertAdjacentHTML(
      "beforeend",
      '<div class="dim">No bookmarks yet - open a file and bookmark the current line from here.</div>'
    );
}
$("toolBookmarks").onclick = () => {
  hideTools();
  renderBookmarks();
};
async function checkQuiet() {
  const chip = $("probChip");
  if (!currentFile || !/\.(py|js|mjs|json)$/i.test(currentFile)) {
    chip.classList.add("hidden");
    return;
  }
  try {
    const d = await postJson("/api/check", { path: currentFile });
    if (d && d.ok === false) {
      chip.textContent = "\u26A0 problem" + (d.line ? " \xB7 line " + d.line : "");
      chip.classList.remove("hidden");
      chip.onclick = () => runProblems();
    } else {
      chip.classList.add("hidden");
    }
  } catch (e) {
    chip.classList.add("hidden");
  }
}
function wordAtCursor() {
  const pos = view.state.selection.main.head;
  const doc = view.state.doc;
  const isWord = (ch) => /[A-Za-z0-9_$]/.test(ch);
  let from = pos;
  let to = pos;
  while (from > 0 && isWord(doc.sliceString(from - 1, from))) from--;
  while (to < doc.length && isWord(doc.sliceString(to, to + 1))) to++;
  return { word: doc.sliceString(from, to), from, to };
}
function updateCrumbs() {
  const el = $("crumbPath");
  if (!el) return;
  if (!currentFile) {
    el.textContent = "";
    $("crumbBlame").textContent = "";
    return;
  }
  let out = currentFile.split("/").join(" \u203A ");
  let lineNo = 1;
  try {
    lineNo = view.state.doc.lineAt(
      view.state.selection.main.head
    ).number;
    const syms = extractSymbols(view.state.doc.toString());
    let cur = null;
    for (const s of syms) {
      if (s.line <= lineNo) cur = s;
      else break;
    }
    if (cur) out += " \u203A \u0192 " + cur.name;
  } catch (e) {
  }
  el.textContent = out;
  queueBlame(currentFile, lineNo);
}
var pendingPos = {};
function saveSession() {
  try {
    const pos = {};
    for (const p of tabOrder) {
      const st = p === currentFile ? view.state : tabStates.get(p);
      if (st) pos[p] = st.selection.main.head;
    }
    localStorage.setItem("ghostide-session", JSON.stringify({
      tabs: [...tabOrder],
      current: currentFile,
      pos
    }));
  } catch (e) {
  }
}
(async () => {
  try {
    const s = JSON.parse(
      localStorage.getItem("ghostide-session") || "null"
    );
    if (!s || !s.tabs || !s.tabs.length) return;
    pendingPos = s.pos || {};
    const fr = await fetch("/api/files");
    const fd = await fr.json();
    const known = new Set((fd.files || []).filter((x) => x.type === "file").map((x) => x.path));
    for (const p of s.tabs) {
      if (known.has(p)) await openFile(p, true);
    }
    if (s.current && known.has(s.current) && tabOrder.includes(s.current) && s.current !== currentFile) {
      stashTab();
      activateTab(s.current);
    }
  } catch (e) {
  } finally {
    window.__ghostRestoreDone = true;
  }
})();
$("toolRename").onclick = async () => {
  hideTools();
  const w = wordAtCursor();
  if (!w.word) {
    alert("Put the cursor on a name (function, variable) first.");
    return;
  }
  if (dirty) {
    alert("Save your changes first - rename works on the saved files, and your open edits would go stale.");
    return;
  }
  const nn = prompt("Rename symbol '" + w.word + "' to:", w.word);
  if (!nn || nn === w.word) return;
  const d = await postJson(
    "/api/rename-symbol",
    { word: w.word, replacement: nn }
  );
  if (d.error) {
    alert(d.error);
    return;
  }
  alert("Renamed " + d.replacements + " occurrence(s) in " + d.filesChanged + " file(s).");
  if (currentFile && d.filesChanged && view.state.doc.toString().includes(w.word)) {
    const path = currentFile;
    const ti = tabOrder.indexOf(path);
    if (ti >= 0) tabOrder.splice(ti, 1);
    tabStates.delete(path);
    tabDirty.set(path, false);
    currentFile = null;
    await openFile(path, true);
  }
  loadFiles();
};
$("toolDef").onclick = async () => {
  hideTools();
  const w = wordAtCursor();
  if (!w.word) {
    alert("Put the cursor on a name first.");
    return;
  }
  let hits = [];
  try {
    const r = await fetch("/api/symbols/search?name=" + encodeURIComponent(w.word));
    const d = await r.json();
    if (d.symbols) hits = d.symbols;
  } catch (e) {
  }
  if (!hits.length) {
    const pats = [
      "def " + w.word,
      "class " + w.word,
      "function " + w.word,
      "const " + w.word + " =",
      "let " + w.word + " =",
      "var " + w.word + " =",
      w.word + " = function",
      w.word + ": function"
    ];
    for (const q of pats) {
      const d = await postJson("/api/search", { query: q });
      if (d.matches && d.matches.length) {
        hits = d.matches;
        break;
      }
    }
    const seen = /* @__PURE__ */ new Set();
    hits = hits.filter((h) => {
      const k = h.path + ":" + h.line;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  if (!hits.length) {
    alert("No definition found for '" + w.word + "' in the workspace index.");
    return;
  }
  if (hits.length === 1) {
    const h = hits[0];
    if (h.path !== currentFile) await openFile(h.path);
    jumpToLine(h.line);
    return;
  }
  $("todoTitle").textContent = "Definitions of " + w.word;
  const box = $("todoResults");
  box.innerHTML = "";
  for (const h of hits) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = (h.kind ? h.kind + "  " : "") + h.path + " \xB7 line " + h.line;
    row.onclick = async () => {
      $("todoPanel").classList.add("hidden");
      if (h.path !== currentFile) await openFile(h.path);
      jumpToLine(h.line);
    };
    box.appendChild(row);
  }
  $("todoPanel").classList.remove("hidden");
};
$("toolRefs").onclick = async () => {
  hideTools();
  const w = wordAtCursor();
  if (!w.word) {
    alert("Put the cursor on a name first.");
    return;
  }
  $("todoTitle").textContent = "References to " + w.word + "\u2026";
  const box = $("todoResults");
  box.innerHTML = '<div class="dim">Searching the index\u2026</div>';
  $("todoPanel").classList.remove("hidden");
  const r = await fetch("/api/references?name=" + encodeURIComponent(w.word));
  const d = await r.json();
  box.innerHTML = "";
  $("todoTitle").textContent = "References: " + w.word + " (" + (d.total || 0) + (d.truncated ? ", first 300" : "") + ")";
  if (d.error || !d.references || !d.references.length) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = d.error || "No occurrences of '" + w.word + "' - references are tracked for names that are defined somewhere in the workspace.";
    box.appendChild(el);
    return;
  }
  for (const h of d.references) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = h.path + " \xB7 " + h.line + "  " + h.text;
    row.onclick = async () => {
      $("todoPanel").classList.add("hidden");
      if (h.path !== currentFile) await openFile(h.path);
      jumpToLine(h.line);
    };
    box.appendChild(row);
  }
};
$("menuCopyContents").onclick = async () => {
  $("fileMenu").classList.add("hidden");
  if (!menuTarget || menuTarget.type === "dir") return;
  const r = await fetch("/api/file?path=" + encodeURIComponent(menuTarget.path));
  const d = await r.json();
  if (d.error) {
    alert(d.error);
    return;
  }
  try {
    await navigator.clipboard.writeText(d.content || "");
  } catch (e) {
    prompt("Copy the contents:", d.content || "");
  }
};
$("aiWrite").onclick = async () => {
  hideTools();
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  if (!modelUp) {
    alert("Start the model first.");
    return;
  }
  const head = view.state.selection.main.head;
  const lineNo = view.state.doc.lineAt(head).number;
  let comment = "";
  let commentLine = lineNo;
  for (let n = lineNo; n >= Math.max(1, lineNo - 3); n--) {
    const t = view.state.doc.line(n).text.trim();
    if (/^(#|\/\/|\/\*|\*)/.test(t)) {
      comment = t.replace(/^(#|\/\/|\/\*+|\*+)\s?/, "").trim();
      if (comment) {
        commentLine = n;
        break;
      }
    }
  }
  if (!comment) {
    alert("Put the cursor on (or just under) a comment that describes the code you want.");
    return;
  }
  const lineObj = view.state.doc.line(commentLine);
  inlineTarget = { from: lineObj.to, to: lineObj.to };
  $("inlineAiOut").textContent = "Ghost is writing\u2026";
  $("inlineAiApply").disabled = true;
  $("inlineAiReview").classList.remove("hidden");
  try {
    let out = await collectChat([
      { role: "system", content: BEHAVIOR.systemPrompt },
      { role: "user", content: "Write the code described by this comment. Reply with ONLY the code - no explanations, no markdown fences.\nFile: " + currentFile + "\nComment: " + comment }
    ], 768);
    out = (out || "").trim();
    const fence = out.match(/^```\w*\n([\s\S]*?)```$/);
    if (fence) out = fence[1];
    inlineResult = out ? "\n" + out : "";
    $("inlineAiOut").textContent = out || "(empty reply)";
    $("inlineAiApply").disabled = !out;
  } catch (e) {
    $("inlineAiOut").textContent = "Failed: " + e;
  }
};
var blameTimer = null;
var blameKey = "";
function queueBlame(path, line) {
  const key = path + ":" + line;
  if (key === blameKey) return;
  blameKey = key;
  clearTimeout(blameTimer);
  blameTimer = setTimeout(async () => {
    const el = $("crumbBlame");
    try {
      const r = await fetch("/api/git/blame?path=" + encodeURIComponent(path) + "&line=" + line);
      const d = await r.json();
      if (blameKey !== key) return;
      if (d.ok && d.author) {
        const when = d.time ? new Date(d.time * 1e3).toLocaleDateString() : "";
        el.textContent = "  \xB7  \u{1F464} " + d.author + (d.summary ? " \xB7 " + d.summary : "") + (when ? " \xB7 " + when : "");
      } else {
        el.textContent = "";
      }
    } catch (e) {
      el.textContent = "";
    }
  }, 500);
}
async function reloadCurrentFromDisk() {
  if (!currentFile) return;
  const path = currentFile;
  const ti = tabOrder.indexOf(path);
  if (ti >= 0) tabOrder.splice(ti, 1);
  tabStates.delete(path);
  tabDirty.set(path, false);
  currentFile = null;
  await openFile(path, true);
}
function fmtSnapTs(ts) {
  const m = ts.match(/^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/);
  if (!m) return ts;
  return m[1] + "-" + m[2] + "-" + m[3] + " " + m[4] + ":" + m[5] + ":" + m[6];
}
$("toolHistory").onclick = async () => {
  hideTools();
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  $("todoTitle").textContent = "Local history: " + currentFile;
  const box = $("todoResults");
  box.innerHTML = '<div class="dim">Loading\u2026</div>';
  $("todoPanel").classList.remove("hidden");
  const r = await fetch("/api/history?path=" + encodeURIComponent(currentFile));
  const d = await r.json();
  box.innerHTML = "";
  const hint = document.createElement("div");
  hint.className = "dim";
  hint.textContent = "Every save keeps the previous version here. Tap a snapshot to load it into the editor - nothing is written until you Save.";
  box.appendChild(hint);
  if (d.error) {
    hint.textContent = d.error;
    return;
  }
  if (!d.entries || !d.entries.length) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = "No snapshots yet - save this file after an edit and its previous version will appear here.";
    box.appendChild(el);
    return;
  }
  for (const e of d.entries) {
    const row = document.createElement("div");
    row.className = "findRow";
    const now = view ? view.state.doc.length : 0;
    const diff = now ? e.size - now : 0;
    const delta = !now ? "" : Math.abs(diff) < 1024 ? " \xB7 about the same size as now" : diff < 0 ? " \xB7 " + Math.round(-diff / 1024) + " KB smaller than now" : " \xB7 " + Math.round(diff / 1024) + " KB larger than now";
    row.textContent = "\u{1F558} " + fmtSnapTs(e.ts) + "  \xB7  " + Math.max(1, Math.round(e.size / 1024)) + " KB" + delta;
    row.onclick = async () => {
      const rr = await fetch("/api/history/file?path=" + encodeURIComponent(currentFile) + "&ts=" + encodeURIComponent(e.ts));
      const dd = await rr.json();
      if (dd.error) {
        alert(dd.error);
        return;
      }
      accepting = true;
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: dd.content
        },
        selection: { anchor: 0 }
      });
      accepting = false;
      $("todoPanel").classList.add("hidden");
      setSaveState("snapshot " + fmtSnapTs(e.ts) + " loaded - Save to keep it");
      view.focus();
    };
    box.appendChild(row);
  }
};
$("toolCheckAll").onclick = async () => {
  hideTools();
  $("todoTitle").textContent = "Project problems";
  const box = $("todoResults");
  box.innerHTML = '<div class="dim">Checking the project\u2026</div>';
  $("todoPanel").classList.remove("hidden");
  const r = await fetch("/api/check-all");
  const d = await r.json();
  box.innerHTML = "";
  if (d.error) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = d.error;
    box.appendChild(el);
    return;
  }
  if (!d.problems || !d.problems.length) {
    const el = document.createElement("div");
    el.className = "findRow";
    el.textContent = "\u2713 No problems in " + d.checked + " checked file(s)";
    box.appendChild(el);
    return;
  }
  for (const p of d.problems) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = "\u2716 " + p.path + (p.line ? " \xB7 line " + p.line : "") + " \u2014 " + (p.message || "syntax error");
    row.onclick = async () => {
      $("todoPanel").classList.add("hidden");
      if (p.path !== currentFile) await openFile(p.path);
      if (p.line) jumpToLine(p.line);
    };
    box.appendChild(row);
  }
};
var repoMapOnce = false;
var repoMapCache = { at: 0, text: "" };
async function getRepoMap() {
  if (Date.now() - repoMapCache.at < 6e4 && repoMapCache.text)
    return repoMapCache.text;
  const r = await fetch("/api/repomap?budget=6000");
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  repoMapCache = { at: Date.now(), text: d.map || "" };
  return repoMapCache.text;
}
function renderAtlas(box, st) {
  box.innerHTML = "";
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = "\u{1F5FA} " + (st.title || "project") + " - " + st.files.length + " files \xB7 ~" + st.totalTokens + " est tokens (GhostAtlas, built on GhostSlice data; counts are estimates)";
  box.appendChild(head);
  if (st.git) {
    const g = document.createElement("div");
    g.className = "dim";
    g.textContent = st.git.available ? "git: " + st.git.total_commits + " commits (" + (st.git.window || "recent window") + ")" : "git: not available for this project";
    box.appendChild(g);
  }
  for (const p of st.packages) {
    const row = document.createElement("div");
    row.className = "todorow";
    const label = document.createElement("span");
    label.textContent = "\u{1F4E6} " + (p.label || p.path || "(root)") + " - " + p.files + " files";
    row.appendChild(label);
    const chip = document.createElement("span");
    chip.className = "symkind";
    chip.textContent = "~" + (p.tokens || 0) + " tok" + (p.share != null ? " \xB7 " + p.share + "%" : "");
    row.appendChild(chip);
    box.appendChild(row);
  }
  for (const f of st.files) {
    const row = document.createElement("div");
    row.className = "findRow";
    const main = document.createElement("span");
    main.textContent = f.path;
    row.appendChild(main);
    const meta = document.createElement("span");
    meta.className = "dim";
    meta.textContent = " \xB7 ~" + (f.tokens || 0) + " tok" + (f.symbols && f.symbols.length ? " \xB7 " + f.symbols.length + " symbols" : "") + (f.importer_count ? " \xB7 " + f.importer_count + " importers" : "");
    row.appendChild(meta);
    row.onclick = () => {
      openFile(f.path);
    };
    box.appendChild(row);
  }
  if (st.dead.length) {
    const dh = document.createElement("div");
    dh.className = "dim";
    dh.textContent = "Dead-code candidates (the tool's list):";
    box.appendChild(dh);
    for (const d of st.dead) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = d.path + " - " + (d.reason || "");
      row.onclick = () => {
        openFile(d.path);
      };
      box.appendChild(row);
    }
  }
}
$("toolRepoMap").onclick = async () => {
  hideTools();
  $("todoTitle").textContent = "Repo map";
  const box = $("todoResults");
  box.innerHTML = "";
  $("todoPanel").classList.remove("hidden");
  const tabs = document.createElement("div");
  tabs.className = "findRow";
  const tabMap = document.createElement("button");
  tabMap.className = "ghostbtn";
  tabMap.textContent = "Repo map";
  const tabAtlas = document.createElement("button");
  tabAtlas.className = "ghostbtn";
  tabAtlas.textContent = "\u{1F5FA} Atlas";
  tabs.appendChild(tabMap);
  tabs.appendChild(tabAtlas);
  box.appendChild(tabs);
  const viewBox = document.createElement("div");
  box.appendChild(viewBox);
  let atlasCache = null;
  const showMap = async () => {
    tabMap.disabled = true;
    tabAtlas.disabled = false;
    viewBox.innerHTML = '<div class="dim">Building the map\u2026</div>';
    try {
      const mapText = await getRepoMap();
      viewBox.innerHTML = "";
      const arm = document.createElement("div");
      arm.className = "findRow";
      arm.textContent = settings.repoMap ? "\u2713 The map rides along with every chat message (Settings \u2192 repo map is on)" : "\u2795 Attach this map to my next chat message";
      arm.onclick = () => {
        repoMapOnce = true;
        arm.textContent = "\u2713 Armed - it will ride along with your next chat message";
      };
      viewBox.appendChild(arm);
      const pre = document.createElement("div");
      pre.className = "mapText";
      pre.textContent = mapText || "(no symbols yet)";
      viewBox.appendChild(pre);
    } catch (e) {
      viewBox.innerHTML = "";
      const el = document.createElement("div");
      el.className = "dim";
      el.textContent = "Repo map unavailable: " + e.message;
      viewBox.appendChild(el);
    }
  };
  const showAtlas = async () => {
    tabAtlas.disabled = true;
    tabMap.disabled = false;
    viewBox.innerHTML = '<div class="dim">Building the atlas with GhostAtlas\u2026</div>';
    try {
      if (!atlasCache) {
        const d = await postJson("/api/eco/atlas", {});
        atlasCache = atlasState(d);
        if (!atlasCache)
          throw new Error(d.error || "the tool could not run");
      }
      renderAtlas(viewBox, atlasCache);
    } catch (e) {
      viewBox.innerHTML = "";
      const el = document.createElement("div");
      el.className = "dim";
      el.textContent = "Atlas unavailable: " + e.message;
      viewBox.appendChild(el);
    }
  };
  tabMap.onclick = showMap;
  tabAtlas.onclick = showAtlas;
  showMap();
};
var pendingRefactor = null;
function anyOpenDirty() {
  if (dirty) return true;
  for (const v of tabDirty.values()) if (v) return true;
  return false;
}
async function previewRefactor(title, payload) {
  const d = await postJson("/api/refactor", payload);
  if (d.error) {
    alert(d.error);
    return;
  }
  pendingRefactor = { title, payload };
  $("diffTitle").textContent = title + " - preview";
  $("diffOut").textContent = d.diff || "(no text changes - the file move itself)";
  $("diffApply").classList.remove("hidden");
  $("diffDiscard").classList.remove("hidden");
  $("diffPanel").classList.remove("hidden");
}
function closeDiff() {
  pendingRefactor = null;
  $("diffApply").classList.add("hidden");
  $("diffDiscard").classList.add("hidden");
  $("diffPanel").classList.add("hidden");
}
$("diffClose").onclick = closeDiff;
$("diffDiscard").onclick = closeDiff;
$("diffApply").onclick = async () => {
  if (!pendingRefactor) return;
  const { title, payload } = pendingRefactor;
  const d = await postJson(
    "/api/refactor",
    Object.assign({}, payload, { apply: true })
  );
  if (d.error) {
    alert(d.error);
    return;
  }
  closeDiff();
  const changed = new Set(d.files || []);
  if (d.move) {
    const wasOpen = tabOrder.includes(d.move.from);
    if (tabStates.has(d.move.from)) closeTab(d.move.from);
    if (wasOpen) await openFile(d.move.to, true);
  }
  for (const p of changed) {
    if (p === currentFile) await reloadCurrentFromDisk();
    else if (tabStates.has(p)) tabStates.delete(p);
  }
  loadFiles();
  setSaveState("refactor applied: " + title);
};
$("toolExtractFn").onclick = () => {
  hideTools();
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  if (dirty) {
    alert("Save first - refactoring works on the saved file.");
    return;
  }
  const sel = view.state.selection.main;
  if (sel.empty) {
    alert("Select the statements to extract first.");
    return;
  }
  let startLine = view.state.doc.lineAt(sel.from).number;
  let endLine = view.state.doc.lineAt(sel.to).number;
  if (view.state.doc.lineAt(sel.to).from === sel.to) endLine--;
  const name = prompt("New function name:", "extracted");
  if (!name) return;
  previewRefactor("Extract function " + name, {
    op: "extract-function",
    path: currentFile,
    startLine,
    endLine,
    name
  });
};
$("toolExtractVar").onclick = () => {
  hideTools();
  if (!currentFile) {
    alert("Open a file first.");
    return;
  }
  if (dirty) {
    alert("Save first - refactoring works on the saved file.");
    return;
  }
  const sel = view.state.selection.main;
  if (sel.empty) {
    alert("Select an expression on one line first.");
    return;
  }
  const lineObj = view.state.doc.lineAt(sel.from);
  if (view.state.doc.lineAt(sel.to).number !== lineObj.number) {
    alert("Extract variable works on a single line for now.");
    return;
  }
  const name = prompt("New variable name:", "value");
  if (!name) return;
  previewRefactor("Extract variable " + name, {
    op: "extract-variable",
    path: currentFile,
    line: lineObj.number,
    startCol: sel.from - lineObj.from,
    endCol: sel.to - lineObj.from,
    name
  });
};
$("toolInline").onclick = () => {
  hideTools();
  const w = wordAtCursor();
  if (!w.word) {
    alert("Put the cursor on a variable name first.");
    return;
  }
  if (anyOpenDirty()) {
    alert("Save all open files first - inline rewrites every file that uses " + w.word + ".");
    return;
  }
  previewRefactor("Inline " + w.word, { op: "inline", name: w.word });
};
$("menuMove").onclick = () => {
  $("fileMenu").classList.add("hidden");
  if (!menuTarget || menuTarget.type === "dir") return;
  if (anyOpenDirty()) {
    alert("Save all open files first - moving a file rewrites the files that import it.");
    return;
  }
  const to = prompt(
    "Move " + menuTarget.path + " to:",
    menuTarget.path
  );
  if (!to || to === menuTarget.path) return;
  previewRefactor("Move " + menuTarget.path + " \u2192 " + to, {
    op: "move",
    from: menuTarget.path,
    to
  });
};
var AGENT_MAX_STEPS = 50;
var AGENT_PLAN_MAX_STEPS = 20;
var agentRunning = false;
var agentStop = false;
var agentPause = false;
var agentQueue = [];
function agentPillShow(label) {
  const pill = $("agentPill");
  if (!pill) return;
  pill.classList.remove("hidden");
  const t = $("agentPillTxt");
  if (t) t.textContent = label;
  const pb = $("agentPillPause");
  if (pb) pb.textContent = agentPause ? "\u25B6" : "\u23F8";
}
function agentPillStep(text) {
  const t = $("agentPillTxt");
  if (t && agentRunning) t.textContent = text;
  if (agentRunning) a11yProgress(text);
}
function agentPillHide() {
  const pill = $("agentPill");
  if (pill) pill.classList.add("hidden");
}
var AGENT_RULES = [
  "You are Ghost in AGENT MODE. Complete the task by",
  "replying with exactly ONE action per message:",
  "READ <path> - ask for a file's current content",
  "SEARCH <query> - search the whole workspace for text",
  "SEMANTIC <query> - search code by meaning with the local neural embedding index (the result says when the lexical meaning search answered instead)",
  "LIST [path] - list workspace files (optionally under a path)",
  "WRITE <path> - on the next line a fenced code block with",
  "  the file's complete new content (whole file, no fragments)",
  "EDIT <path> - on the following lines TWO fenced blocks:",
  "  the first holds the exact existing text to replace, the",
  "  second the replacement text. Prefer EDIT for small changes.",
  "RUN <command> - run a terminal command in the workspace",
  "  (the user approves each command; output comes back to you)",
  "DELETE <path> - stage a file for deletion",
  "TODO <text> - add an item to the task plan list",
  "STEP_DONE <text or number> - mark a plan item done",
  "CHECK - syntax-check everything you have staged",
  "REVERSE <path> - inspect a file or binary with GhostRE",
  "ECO <tool> - run an ecosystem tool (ghostindex, ghostdeps)",
  "VERIFY - run the full verify pipeline (checks + tests)",
  "CONTEXT - fetch the repo map (GhostAtlas) when you need",
  "  the project's shape mid-task",
  "TEST [path] - run the project tests (one file, or all)",
  "GIT status / GIT diff / GIT log / GIT branches / GIT stash / GIT tags - repository state",
  "MCP <server> <tool> <json-args> - call a tool on a",
  "  configured MCP server; your briefing lists the servers",
  "  and tools available, if any",
  "EXPLORE <question> - delegate a focused read-only",
  "  question to a sub-run (it can only read and search);",
  "  its summary comes back to you as the result",
  "NOTE <text> - append one line to your own scratchpad",
  "  (.ghostide/agent-notes.md), which your briefing",
  "  includes on future runs in this workspace",
  "Depending on the user's approval policy, RUN and DELETE",
  "may go to an approval queue instead of happening; the",
  "result message will say so when it does.",
  "DONE <one-line summary> - the task is complete",
  "ASK <question> - you need the user to decide something",
  "You may BATCH several read-only actions in one reply, one",
  "per line: READ, SEARCH, SEMANTIC, LIST, REVERSE, ECO, GIT, TODO,",
  "STEP_DONE. Never batch WRITE, EDIT, RUN or DELETE.",
  "Rules: never invent file contents - READ a file before",
  "rewriting it. Keep every WRITE and EDIT syntactically valid.",
  "DONE is gated: if your staged files fail their automatic",
  "checks, DONE is refused and the failures come back to you",
  "to fix first (a limited number of repair rounds).",
  "Do not explain outside the action line. You have at most " + AGENT_MAX_STEPS + " actions."
].join("\n");
var AGENT_PLAN_RULES = [
  "You are Ghost in PLAN MODE. Research the task and write a",
  "plan. You may NOT edit anything. Reply with exactly ONE",
  "action per message:",
  "READ <path> - ask for a file's current content",
  "SEARCH <query> - search the whole workspace for text",
  "SEMANTIC <query> - search code by meaning with the local neural embedding index (the result says when the lexical meaning search answered instead)",
  "LIST [path] - list workspace files",
  "REVERSE <path> - inspect a file or binary with GhostRE",
  "ECO <tool> - run an ecosystem tool (ghostindex, ghostdeps)",
  "GIT status / GIT diff / GIT log / GIT branches / GIT stash / GIT tags - repository state",
  "You may BATCH several read-only actions in one reply, one",
  "per line: READ, SEARCH, SEMANTIC, LIST, REVERSE, ECO, GIT, TODO.",
  "TODO <text> - add one step of the plan",
  "DONE <one-line summary> - on the following lines, a fenced",
  "  block with the full written plan in markdown",
  "ASK <question> - you need the user to decide something",
  "Add each plan step as a TODO as you work it out, then finish",
  "with DONE and the written plan. You have at most " + AGENT_PLAN_MAX_STEPS + " actions."
].join("\n");
async function semanticForAgent(query) {
  const d = await postJson("/api/embed/search", { query });
  if (!d.error && d.available && d.engine === "neural") {
    const rs2 = (d.results || []).slice(0, 12);
    return "Semantic results for " + query + " (answered by the neural embedding index):\n" + (rs2.length ? rs2.map((x) => x.path + ":" + x.start_line + " " + (x.name || "") + " " + x.excerpt).join("\n") : "(no matches)");
  }
  const note = d.error || d.notice || "the neural index is unavailable";
  const l = await postJson("/api/semsearch", { query });
  const rs = (l.results || []).slice(0, 12);
  return "Semantic results for " + query + " (neural index unavailable: " + note + "; answered by lexical meaning search):\n" + (rs.length ? rs.map((x) => x.path + ":" + x.line + " " + x.name).join("\n") : "(no matches)");
}
function parseAgentAction(reply) {
  const text = reply || "";
  let m = text.match(/^\s*READ\s+(\S+)\s*$/m);
  if (m) return { type: "read", path: m[1] };
  m = text.match(/^\s*WRITE\s+(\S+)\s*\n```[a-zA-Z0-9]*\n([\s\S]*?)```/m);
  if (m) {
    let content = m[2];
    if (!content.endsWith("\n")) content += "\n";
    return { type: "write", path: m[1], content };
  }
  if (/^\s*CHECK\s*$/m.test(text)) return { type: "check" };
  m = text.match(/^\s*DONE\s*(.*)$/m);
  if (m) return { type: "done", summary: m[1] || "" };
  m = text.match(/^\s*ASK\s+(.+)$/m);
  if (m) return { type: "ask", question: m[1].trim() };
  return { type: "unknown", raw: text.slice(0, 200) };
}
window.__ghostParseAgent = parseAgentAction;
function parseAgent2Action(reply) {
  const text = reply || "";
  let m = text.match(/^\s*EDIT\s+(\S+)\s*\n```[a-zA-Z0-9]*\n([\s\S]*?)```\s*\n```[a-zA-Z0-9]*\n([\s\S]*?)```/m);
  if (m) return { type: "edit", path: m[1], oldText: m[2], newText: m[3] };
  m = text.match(/^\s*EDIT\s+(\S+)\s*\n```[a-zA-Z0-9]*\n([\s\S]*?)```/m);
  if (m) {
    const parts = splitEditMarkers(m[2]);
    if (parts) return {
      type: "edit",
      path: m[1],
      oldText: parts[0],
      newText: parts[1]
    };
    return { type: "editbad", path: m[1] };
  }
  m = text.match(/^\s*SEMANTIC\s+(.+)$/m);
  if (m) return { type: "semantic", query: m[1].trim() };
  m = text.match(/^\s*SEARCH\s+(.+)$/m);
  if (m) return { type: "search", query: m[1].trim() };
  m = text.match(/^\s*LIST(?:\s+(\S+))?\s*$/m);
  if (m) return { type: "list", path: m[1] || "" };
  m = text.match(/^\s*RUN\s+(.+)$/m);
  if (m) return { type: "run", command: m[1].trim() };
  m = text.match(/^\s*DELETE\s+(\S+)\s*$/m);
  if (m) return { type: "delete", path: m[1] };
  m = text.match(/^\s*TODO\s+(.+)$/m);
  if (m) return { type: "todo", text: m[1].trim() };
  m = text.match(/^\s*STEP_DONE\s+(.+)$/m);
  if (m) return { type: "stepdone", text: m[1].trim() };
  m = text.match(/^\s*DONE\s*(.*)$/m);
  if (m) {
    const fm = text.match(/```[a-zA-Z0-9]*\n([\s\S]*?)```/);
    return {
      type: "done",
      summary: (m[1] || "").trim(),
      plan: fm ? fm[1] : ""
    };
  }
  m = text.match(/^\s*READ\s+(\S+)\s*$/m);
  if (m) return { type: "read", path: m[1] };
  m = text.match(/^\s*WRITE\s+(\S+)\s*\n```[a-zA-Z0-9]*\n([\s\S]*?)```/m);
  if (m) {
    let content = m[2];
    if (!content.endsWith("\n")) content += "\n";
    return { type: "write", path: m[1], content };
  }
  if (/^\s*CHECK\s*$/m.test(text)) return { type: "check" };
  m = text.match(/^\s*ASK\s+(.+)$/m);
  if (m) return { type: "ask", question: m[1].trim() };
  return { type: "unknown", raw: text.slice(0, 200) };
}
function splitEditMarkers(block) {
  const s = /^\s*<<<<<<< SEARCH\n/.exec(block || "");
  if (!s) return null;
  const rest = block.slice(s[0].length);
  const mid = rest.indexOf("\n=======\n");
  if (mid < 0) return null;
  const tail = rest.slice(mid + "\n=======\n".length);
  const end = tail.indexOf("\n>>>>>>> REPLACE");
  if (end < 0) return null;
  return [rest.slice(0, mid + 1), tail.slice(0, end + 1)];
}
function applyEditPatch(content, oldText, newText) {
  if (content == null) return {
    ok: false,
    error: "file does not exist yet - create it with WRITE"
  };
  if (!oldText) return {
    ok: false,
    error: "the old-text block is empty"
  };
  const first = content.indexOf(oldText);
  if (first < 0) return {
    ok: false,
    error: "old text not found in the file - READ it again and copy the exact text, including whitespace"
  };
  if (content.indexOf(oldText, first + 1) >= 0) return {
    ok: false,
    error: "old text appears more than once - include more surrounding lines so it matches exactly one place"
  };
  return { ok: true, content: content.slice(0, first) + newText + content.slice(first + oldText.length) };
}
function normalizeAgentTodos(list) {
  const out = [];
  if (!Array.isArray(list)) return out;
  for (const t of list) {
    if (!t || typeof t.text !== "string") continue;
    const text = t.text.trim().slice(0, 200);
    if (text) out.push({ text, done: !!t.done });
  }
  return out.slice(0, 60);
}
function addAgentTodo(todos, text) {
  const list = normalizeAgentTodos(todos);
  const clean = String(text || "").trim().slice(0, 200);
  if (clean && !list.some((t) => t.text === clean))
    list.push({ text: clean, done: false });
  return list;
}
function completeAgentTodo(todos, ref) {
  const list = normalizeAgentTodos(todos);
  const key = String(ref || "").trim();
  let idx = -1;
  if (/^\d+$/.test(key)) idx = parseInt(key, 10) - 1;
  if (idx < 0 || idx >= list.length)
    idx = list.findIndex((t) => !t.done && t.text.toLowerCase().includes(key.toLowerCase()));
  if (idx >= 0 && idx < list.length) list[idx].done = true;
  return list;
}
function makeAgentCheckpoint(n, label, step, staged, deletions, todos) {
  const s = {};
  for (const k of Object.keys(staged || {})) s[k] = staged[k];
  return {
    n,
    label: String(label || ""),
    step,
    staged: s,
    deletions: (deletions || []).slice(),
    todos: normalizeAgentTodos(todos)
  };
}
function agentStateSummary(staged, deletions, todos, problems) {
  const files = Object.keys(staged || {});
  const open = normalizeAgentTodos(todos).filter((t) => !t.done).map((t) => t.text);
  return "State so far: " + files.length + " file(s) staged" + (files.length ? " (" + files.join(", ") + ")" : "") + ((deletions || []).length ? "; deletions staged: " + deletions.join(", ") : "") + (open.length ? "; open plan items: " + open.join(" | ") : "") + /* Cycle 6 I10: open check problems survive
     compaction too - they are what a repair is for. */
  ((problems || []).length ? "; open check problems: " + problems.join(" | ") : "") + ".";
}
function compactAgentMessages(messages, summary, limit) {
  const cap = limit || 56e3;
  let total = 0;
  for (const msg of messages) total += (msg.content || "").length;
  if (total <= cap || messages.length <= 8) return messages;
  const head = messages.slice(0, 1);
  const tail = messages.slice(-6);
  return head.concat([{
    role: "user",
    content: "Earlier steps were compacted to save context. " + summary + " Continue with one action, or a batch of read-only actions."
  }], tail);
}
function buildDiskCheckpoint(task, originals, deletedOriginals) {
  return {
    kind: "ghostide-checkpoint",
    version: 1,
    created: (/* @__PURE__ */ new Date()).toISOString(),
    task: String(task || "").slice(0, 300),
    files: originals || {},
    deleted: deletedOriginals || {}
  };
}
function checkpointFileName(date) {
  const d = date || /* @__PURE__ */ new Date();
  const p = (x) => String(x).padStart(2, "0");
  return ".ghostide/checkpoints/ckpt-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + ".json";
}
window.__ghostParseAgent2 = parseAgent2Action;
window.__ghostApplyEdit = applyEditPatch;
var RUN_CKPT_MAX_CHARS = 512e3;
var RUN_RECORD_MAX_STEPS = 400;
function agentRunStamp(date) {
  const d = date || /* @__PURE__ */ new Date();
  const p = (x) => String(x).padStart(2, "0");
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}
function makeAgentRunId(date, rand) {
  return "run-" + agentRunStamp(date) + "-" + String(rand || "0000").replace(/[^a-z0-9]/gi, "").slice(0, 6);
}
function runCheckpointPath(runId) {
  return ".ghostide/checkpoints/ckpt-" + runId + ".json";
}
function planFilePath(date) {
  return ".ghostide/plans/plan-" + agentRunStamp(date) + ".md";
}
function buildPlanFile(task, planText, todos, date) {
  const steps = normalizeAgentTodos(todos);
  const lines = [
    "# GhostIDE plan",
    "",
    "Task: " + String(task || "").slice(0, 300),
    "Created: " + (date || /* @__PURE__ */ new Date()).toISOString(),
    "",
    "Steps:"
  ];
  if (steps.length)
    steps.forEach((t, i) => lines.push(i + 1 + ". " + t.text));
  else lines.push("(no steps recorded)");
  lines.push(
    "",
    "---",
    "",
    String(planText || "").trim(),
    ""
  );
  return lines.join("\n");
}
function planBodyFromFile(content) {
  const text = String(content || "");
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++)
    if (lines[i].trim() === "---")
      return lines.slice(i + 1).join("\n").trim();
  return text.trim();
}
function splitRunOriginals(originals, deletedPaths) {
  const del = new Set(deletedPaths || []);
  const files = {}, deleted = {};
  for (const [p, c] of Object.entries(originals || {})) {
    if (del.has(p)) deleted[p] = c;
    else files[p] = c;
  }
  return { files, deleted };
}
function runChangeKind(path, originals, deletedPaths) {
  if ((deletedPaths || []).includes(path)) return "deleted";
  if (originals && path in originals && originals[path] == null) return "created";
  return "modified";
}
function parseUnifiedDiff(text) {
  const hunks = [];
  let cur = null, gotOld = 0, gotNew = 0;
  for (const line of String(text || "").split("\n")) {
    const m = line.match(
      /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/
    );
    if (m) {
      cur = {
        oldStart: +m[1],
        oldCount: m[2] === void 0 ? 1 : +m[2],
        newStart: +m[3],
        newCount: m[4] === void 0 ? 1 : +m[4],
        lines: []
      };
      hunks.push(cur);
      gotOld = 0;
      gotNew = 0;
      continue;
    }
    if (!cur) continue;
    if (gotOld >= cur.oldCount && gotNew >= cur.newCount) {
      cur = null;
      continue;
    }
    if (line.startsWith("\\")) continue;
    const t = line.charAt(0);
    if (t === " " || t === "+" || t === "-") {
      cur.lines.push({ t, text: line.slice(1) });
      if (t !== "+") gotOld++;
      if (t !== "-") gotNew++;
    } else if (line === "") {
      cur.lines.push({ t: " ", text: "" });
      gotOld++;
      gotNew++;
    }
  }
  return hunks;
}
function reverseUnifiedHunk(content, hunk) {
  const lines = String(content == null ? "" : content).split("\n");
  const newSide = [], oldSide = [];
  for (const l of hunk.lines) {
    if (l.t === " " || l.t === "+") newSide.push(l.text);
    if (l.t === " " || l.t === "-") oldSide.push(l.text);
  }
  if (!newSide.length && !oldSide.length)
    return { ok: false, error: "empty hunk" };
  const start0 = Math.max(0, (hunk.newStart || 1) - 1);
  const matches = (at2) => {
    if (at2 < 0 || at2 + newSide.length > lines.length)
      return false;
    for (let i = 0; i < newSide.length; i++)
      if (lines[at2 + i] !== newSide[i]) return false;
    return true;
  };
  let at = -1;
  if (matches(start0)) at = start0;
  else {
    for (let d = 1; d <= 80 && at < 0; d++) {
      if (matches(start0 - d)) at = start0 - d;
      else if (matches(start0 + d)) at = start0 + d;
    }
  }
  if (at < 0)
    return {
      ok: false,
      error: "this hunk no longer matches the file (it changed since the run) - undo the whole file instead"
    };
  const out = lines.slice(0, at).concat(
    oldSide,
    lines.slice(at + newSide.length)
  );
  return { ok: true, content: out.join("\n") };
}
function buildRunRecord(f) {
  f = f || {};
  const cap = (s, n) => String(s == null ? "" : s).slice(0, n);
  const steps = (Array.isArray(f.steps) ? f.steps : []).slice(0, RUN_RECORD_MAX_STEPS).map((s) => ({
    step: (s && s.step) | 0,
    type: cap(s && s.type, 40),
    target: cap(s && s.target, 200)
  }));
  const approvals = (Array.isArray(f.approvals) ? f.approvals : []).slice(0, 100).map((a) => ({
    kind: cap(a && a.kind, 20),
    target: cap(a && a.target, 200),
    verdict: cap(a && a.verdict, 20)
  }));
  const filesChanged = (Array.isArray(f.filesChanged) ? f.filesChanged : []).slice(0, 200).map((c) => ({
    path: cap(c && c.path, 300),
    kind: cap(c && c.kind, 20)
  }));
  return {
    kind: "ghostide-agent-run",
    version: 1,
    id: cap(f.id, 80),
    mode: f.mode === "plan" ? "plan" : "act",
    task: cap(f.task, 500),
    planPath: f.planPath || null,
    startedAt: f.startedAt || "",
    endedAt: f.endedAt || "",
    outcome: cap(f.outcome, 40),
    summary: cap(f.summary, 500),
    steps,
    approvals,
    filesChanged,
    checkpoint: f.checkpoint || null,
    skipped: (Array.isArray(f.skipped) ? f.skipped : []).slice(0, 100).map((p) => cap(p, 300))
  };
}
window.__ghostRunReview = {
  agentRunStamp,
  makeAgentRunId,
  runCheckpointPath,
  planFilePath,
  buildPlanFile,
  planBodyFromFile,
  splitRunOriginals,
  runChangeKind,
  parseUnifiedDiff,
  reverseUnifiedHunk,
  buildRunRecord,
  RUN_CKPT_MAX_CHARS
};
var TASK_SCHEMA = "ghostide.task";
var TASK_SCHEMA_VERSION = 1;
var TASK_KINDS = ["agent-run", "plan", "note"];
var TASK_STATUSES = [
  "draft",
  "running",
  "waiting-approval",
  "stopped",
  "done",
  "failed"
];
var TASK_MAX_BYTES = 256 * 1024;
var TASK_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
var TASK_TS_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/;
function makeTaskId(date, rand) {
  return "task-" + agentRunStamp(date) + "-" + String(rand || "0000").replace(/[^a-z0-9]/gi, "").slice(0, 6);
}
function taskPlatform() {
  return window.GhostNative ? "android" : "desktop";
}
function taskStatusFromOutcome(outcome) {
  if (outcome === "done" || outcome === "asked")
    return "done";
  if (outcome === "stopped" || outcome === "cap" || outcome === "looping")
    return "stopped";
  return "failed";
}
function taskApprovalsSummary(approvals) {
  const list = Array.isArray(approvals) ? approvals : [];
  let allowed = 0, denied = 0;
  for (const a of list) {
    const v = a && a.verdict;
    if (v === "allowed" || v === "auto" || v === "granted") allowed++;
    else if (v === "denied" || v === "disabled") denied++;
  }
  return { asked: list.length, allowed, denied };
}
function buildTaskRecordFromRun(rec, ctx) {
  rec = rec || {};
  ctx = ctx || {};
  const steps = Array.isArray(rec.steps) ? rec.steps : [];
  const last = steps.length ? steps[steps.length - 1] : null;
  const firstLine = String(rec.task || "").split("\n")[0].trim();
  return {
    schema: TASK_SCHEMA,
    schemaVersion: TASK_SCHEMA_VERSION,
    id: ctx.id || makeTaskId(/* @__PURE__ */ new Date(), ctx.rand),
    kind: rec.mode === "plan" ? "plan" : "agent-run",
    title: (firstLine || (rec.mode === "plan" ? "Plan run" : "Agent run")).slice(0, 200),
    goal: String(rec.task || "").slice(0, 2e4),
    workspace: String(ctx.workspace || ""),
    createdBy: ctx.platform || "desktop",
    status: taskStatusFromOutcome(rec.outcome),
    budget: { stepCap: ctx.stepCap | 0 },
    approvals: taskApprovalsSummary(rec.approvals),
    checkpoint: rec.checkpoint || null,
    planPath: rec.planPath || null,
    steps: {
      count: steps.length,
      lastLabel: last ? (String(last.type || "") + " " + String(last.target || "")).trim().slice(0, 300) : ""
    },
    createdAt: ctx.createdAt || rec.startedAt || (/* @__PURE__ */ new Date()).toISOString(),
    updatedAt: rec.endedAt || rec.startedAt || (/* @__PURE__ */ new Date()).toISOString(),
    payload: Object.assign({
      runId: rec.id || "",
      outcome: rec.outcome || "",
      summary: rec.summary || "",
      filesChanged: Array.isArray(rec.filesChanged) ? rec.filesChanged : [],
      skipped: Array.isArray(rec.skipped) ? rec.skipped : []
    }, ctx.payloadExtra || {})
  };
}
function validateTaskRecord(rec, rawLen) {
  if (typeof rawLen === "number" && rawLen > TASK_MAX_BYTES)
    return "task record too large (limit " + TASK_MAX_BYTES + " bytes)";
  if (!rec || typeof rec !== "object" || Array.isArray(rec))
    return "task record must be a JSON object";
  if (rec.schema !== TASK_SCHEMA)
    return "not a GhostIDE task record";
  const ver = rec.schemaVersion;
  if (typeof ver !== "number" || !Number.isInteger(ver))
    return "task record has no readable schema version";
  if (ver > TASK_SCHEMA_VERSION)
    return "task record was written by a newer GhostIDE (task schema version " + ver + "); this build reads version " + TASK_SCHEMA_VERSION;
  if (ver < 1)
    return "task record schema version " + ver + " is older than any this build can read";
  if (typeof rec.id !== "string" || !TASK_ID_RE.test(rec.id) || rec.id.includes(".."))
    return "bad task id";
  if (!TASK_KINDS.includes(rec.kind))
    return "task record kind must be one of " + TASK_KINDS.join(", ");
  if (typeof rec.title !== "string" || rec.title.length < 1 || rec.title.length > 200)
    return "task record title must be a string of 1 to 200 characters";
  if (typeof rec.goal !== "string" || rec.goal.length > 2e4)
    return "task record goal must be a string of at most 20000 characters";
  if (typeof rec.workspace !== "string" || rec.workspace.length > 1e3)
    return "task record workspace must be a string of at most 1000 characters";
  if (rec.createdBy !== "desktop" && rec.createdBy !== "android")
    return "task record createdBy must be desktop or android";
  if (!TASK_STATUSES.includes(rec.status))
    return "task record status must be one of " + TASK_STATUSES.join(", ");
  const cap = rec.budget && rec.budget.stepCap;
  if (typeof cap !== "number" || !Number.isInteger(cap) || cap < 0 || cap > 1e5)
    return "task record budget.stepCap must be an integer from 0 to 100000";
  const appr = rec.approvals || {};
  for (const k of ["asked", "allowed", "denied"]) {
    if (typeof appr[k] !== "number" || !Number.isInteger(appr[k]) || appr[k] < 0)
      return "task record approvals must be an object with asked, allowed and denied counts at or above 0";
  }
  const steps = rec.steps || {};
  if (typeof steps.count !== "number" || !Number.isInteger(steps.count) || steps.count < 0 || typeof steps.lastLabel !== "string" || steps.lastLabel.length > 300)
    return "task record steps must be an object with a count at or above 0 and a lastLabel string of at most 300 characters";
  for (const key of ["checkpoint", "planPath"]) {
    const v = rec[key];
    if (v !== null && v !== void 0 && (typeof v !== "string" || v.length > 1e3))
      return "task record " + key + " must be a string of at most 1000 characters or null";
  }
  for (const key of ["createdAt", "updatedAt"]) {
    if (typeof rec[key] !== "string" || !TASK_TS_RE.test(rec[key]))
      return "task record " + key + " must be an ISO 8601 timestamp string";
  }
  if (rec.provenance !== void 0 && (typeof rec.provenance !== "object" || rec.provenance === null || Array.isArray(rec.provenance)))
    return "task record provenance must be an object";
  if (rec.payload !== void 0 && (typeof rec.payload !== "object" || rec.payload === null || Array.isArray(rec.payload)))
    return "task record payload must be an object";
  return null;
}
function taskImportCopy(rec, newId, atIso) {
  const copy = JSON.parse(JSON.stringify(rec));
  copy.id = newId;
  copy.provenance = { importedFrom: {
    id: rec.id,
    platform: rec.createdBy,
    at: atIso
  } };
  return copy;
}
window.__ghostTasks = {
  TASK_SCHEMA,
  TASK_SCHEMA_VERSION,
  TASK_KINDS,
  TASK_STATUSES,
  TASK_MAX_BYTES,
  makeTaskId,
  taskPlatform,
  taskStatusFromOutcome,
  taskApprovalsSummary,
  buildTaskRecordFromRun,
  validateTaskRecord,
  taskImportCopy
};
function postRunRecord(fields) {
  try {
    const rec = buildRunRecord(fields);
    postJson("/api/agent-runs", rec).catch(() => {
    });
    const task = buildTaskRecordFromRun(rec, {
      id: fields.taskId || void 0,
      createdAt: fields.taskCreatedAt || void 0,
      payloadExtra: fields.taskPayloadExtra || void 0,
      platform: taskPlatform(),
      workspace: historyScope || (window.GhostNative ? "on-device" : ""),
      stepCap: fields.taskStepCap != null ? fields.taskStepCap : agentStepCap(),
      rand: Math.random().toString(36).slice(2, 8)
    });
    if (fields.taskId)
      postJson("/api/tasks/update", task).catch(() => {
      });
    else
      postJson("/api/tasks", task).catch(() => {
      });
  } catch (e) {
  }
}
var RUN_CONTEXT_KIND = "ghostide-run-context";
var RUN_CONTEXT_VERSION = 1;
var RUN_CONTEXT_MAX_CHARS = 12e5;
var SUP_ARC_MAX = 40;
var supLiveTaskId = null;
function supSetLiveTask(id) {
  supLiveTaskId = id;
}
function supLiveTask() {
  return supLiveTaskId;
}
function supContextPath(taskId) {
  return ".ghostide/checkpoints/runctx-" + taskId + ".json";
}
function supClone(rec) {
  return JSON.parse(JSON.stringify(rec));
}
function supArcPush(rec, status, at) {
  const out = supClone(rec);
  if (!out.payload) out.payload = {};
  const arc = Array.isArray(out.payload.arc) ? out.payload.arc : [];
  if (!arc.length || arc[arc.length - 1].status !== status)
    arc.push({ status, at });
  while (arc.length > SUP_ARC_MAX) arc.splice(1, 1);
  out.payload.arc = arc;
  return out;
}
function supSetStatus(rec, status, at) {
  const out = supArcPush(rec, status, at);
  out.status = status;
  out.updatedAt = at;
  return out;
}
function supApplyStep(rec, s) {
  const out = supClone(rec);
  out.steps = {
    count: s.count | 0,
    lastLabel: String(s.lastLabel || "").slice(0, 300)
  };
  if (s.approvals) out.approvals = s.approvals;
  if (s.checkpoint) out.checkpoint = s.checkpoint;
  out.updatedAt = s.at;
  return out;
}
function supNewRecord(o) {
  const firstLine = String(o.task || "").split("\n")[0].trim();
  return {
    schema: TASK_SCHEMA,
    schemaVersion: TASK_SCHEMA_VERSION,
    id: o.id,
    kind: "agent-run",
    title: (firstLine || "Agent run").slice(0, 200),
    goal: String(o.task || "").slice(0, 2e4),
    workspace: String(o.workspace || ""),
    createdBy: o.platform || "desktop",
    status: "running",
    budget: { stepCap: o.stepCap | 0 },
    approvals: { asked: 0, allowed: 0, denied: 0 },
    checkpoint: null,
    planPath: o.planPath || null,
    steps: { count: 0, lastLabel: "" },
    createdAt: o.at,
    updatedAt: o.at,
    payload: {
      runId: o.runId || "",
      outcome: "",
      summary: "",
      filesChanged: [],
      skipped: [],
      segments: 1,
      contextPath: supContextPath(o.id),
      arc: [{ status: "running", at: o.at }]
    }
  };
}
function taskDisplayState(rec, liveTaskId) {
  const status = rec && rec.status;
  if (status === "running" || status === "waiting-approval") {
    if (liveTaskId && rec.id === liveTaskId)
      return {
        word: status,
        interrupted: false,
        wasWaiting: false
      };
    return {
      word: "interrupted",
      interrupted: true,
      wasWaiting: status === "waiting-approval"
    };
  }
  return {
    word: status || "",
    interrupted: false,
    wasWaiting: false
  };
}
function resumeBudget(rec) {
  const cap = rec && rec.budget ? rec.budget.stepCap | 0 : 0;
  const used = rec && rec.steps ? rec.steps.count | 0 : 0;
  return {
    cap,
    used,
    remaining: Math.max(0, cap - used)
  };
}
function buildRunContext(o) {
  const capStr = (s, n) => String(s == null ? "" : s).slice(0, n);
  return {
    kind: RUN_CONTEXT_KIND,
    version: RUN_CONTEXT_VERSION,
    taskId: o.taskId,
    runId: o.runId || "",
    task: String(o.task || ""),
    plan: String(o.plan || ""),
    todos: Array.isArray(o.todos) ? o.todos : [],
    staged: o.staged || {},
    deletions: Array.isArray(o.deletions) ? o.deletions : [],
    trail: (Array.isArray(o.trail) ? o.trail : []).slice(-200).map((t) => ({
      step: (t && t.step) | 0,
      type: capStr(t && t.type, 40),
      target: capStr(t && t.target, 200)
    })),
    approvals: Array.isArray(o.approvals) ? o.approvals : [],
    stepCount: o.stepCount | 0,
    savedAt: o.at || ""
  };
}
function fitRunContext(ctx) {
  if (JSON.stringify(ctx).length <= RUN_CONTEXT_MAX_CHARS) return ctx;
  const trimmed = Object.assign(
    {},
    ctx,
    { trail: (ctx.trail || []).slice(-40) }
  );
  if (JSON.stringify(trimmed).length <= RUN_CONTEXT_MAX_CHARS) return trimmed;
  return null;
}
function validateRunContext(ctx, recId) {
  if (!ctx || typeof ctx !== "object" || Array.isArray(ctx))
    return "the saved run context is missing or unreadable";
  if (ctx.ended)
    return "that run already ended (" + (ctx.outcome || "unknown") + "), so there is nothing to resume";
  if (ctx.tooLarge)
    return "the saved run context was too large to store, so this run cannot be resumed";
  if (ctx.kind !== RUN_CONTEXT_KIND)
    return "the saved run context is damaged (it is not a run context)";
  if (ctx.version !== RUN_CONTEXT_VERSION)
    return "the saved run context is damaged (context version " + ctx.version + ")";
  if (ctx.taskId !== recId)
    return "the saved run context belongs to a different task record";
  if (!ctx.staged || typeof ctx.staged !== "object" || Array.isArray(ctx.staged))
    return "the saved run context is damaged (staged changes)";
  if (!Array.isArray(ctx.deletions) || !Array.isArray(ctx.todos) || !Array.isArray(ctx.trail))
    return "the saved run context is damaged (run state)";
  return null;
}
function buildResumeBriefing(rec, ctx) {
  const b = resumeBudget(rec);
  const lines = [];
  lines.push("CONTINUATION: this run continues an earlier run of the same task that was interrupted (the app closed or Android stopped it) after " + b.used + " step(s). It is a new segment of the same task, not a fresh start.");
  lines.push("The task step budget is " + b.cap + " steps across all segments: " + b.used + " are used and you have " + b.remaining + " left.");
  const trail = ctx && ctx.trail || [];
  if (trail.length) {
    lines.push("Steps already taken (most recent last):");
    for (const t of trail.slice(-10))
      lines.push("- step " + t.step + ": " + t.type + (t.target ? " " + t.target : ""));
    if (rec.steps && rec.steps.lastLabel)
      lines.push("Last step: " + rec.steps.lastLabel);
  }
  const stagedPaths = Object.keys(
    ctx && ctx.staged || {}
  );
  if (stagedPaths.length)
    lines.push("These files were already changed and are STILL STAGED (not saved to disk): " + stagedPaths.join(", ") + ". Their staged contents are your current drafts; build on them, do not redo them from scratch.");
  const dels = ctx && ctx.deletions || [];
  if (dels.length)
    lines.push("Deletions already staged: " + dels.join(", ") + ".");
  const open = (ctx && ctx.todos || []).filter((t) => t && !t.done);
  if (open.length)
    lines.push("Plan items still open: " + open.map((t) => t.text).join(" | "));
  lines.push("Continue the task from this state. Do not repeat work that is already done or staged.");
  return lines.join("\n");
}
function approvalNotifyDecision(s) {
  if (!s || !s.waiting) return "idle";
  if (!s.pageHidden) return "foreground";
  if (!s.granted) return "denied";
  return "notify";
}
function taskRecordCreate(rec) {
  return postJson("/api/tasks", rec).catch(() => null);
}
function taskRecordUpdate(rec) {
  return postJson("/api/tasks/update", rec).catch(() => null);
}
async function supWriteContext(path, ctx) {
  const d = await postJson(
    "/api/file",
    { path, content: JSON.stringify(ctx) }
  ).catch(() => null);
  return !!(d && !d.error);
}
async function supDeleteContext(path) {
  await postJson("/api/file/delete", { path }).catch(() => {
  });
}
try {
  window.__ghostSupervision = {
    supNewRecord,
    supSetStatus,
    supApplyStep,
    taskDisplayState,
    resumeBudget,
    buildRunContext,
    fitRunContext,
    validateRunContext,
    buildResumeBriefing,
    approvalNotifyDecision,
    supContextPath,
    supSetLiveTask,
    supLiveTask,
    RUN_CONTEXT_MAX_CHARS
  };
} catch (e) {
}
var SUP_TOKEN_HEADER = "X-Supervision-Token";
var SUP_REMOTE_FRESH_MS = 12e4;
var supMemTokens = {};
var supClientForce = null;
function supClientForced(v) {
  supClientForce = v === null || v === void 0 ? null : !!v;
}
function supClientContext() {
  if (supClientForce !== null) return supClientForce;
  try {
    if (!window.GhostNative) return false;
    const h = location.hostname;
    return h !== "127.0.0.1" && h !== "localhost" && h !== "::1" && h !== "";
  } catch (e) {
    return false;
  }
}
function supHasNativeStore() {
  try {
    return !!(window.GhostNative && window.GhostNative.savePairToken && window.GhostNative.pairToken);
  } catch (e) {
    return false;
  }
}
function supStoredToken(host) {
  if (supHasNativeStore()) {
    try {
      return window.GhostNative.pairToken(host) || "";
    } catch (e) {
      return "";
    }
  }
  return supMemTokens[host] || "";
}
function supStoreToken(host, tok) {
  if (supHasNativeStore()) {
    try {
      window.GhostNative.savePairToken(host, tok);
      return "keystore";
    } catch (e) {
    }
  }
  supMemTokens[host] = tok;
  return "memory";
}
function supClearToken(host) {
  try {
    if (window.GhostNative && window.GhostNative.removePairToken)
      window.GhostNative.removePairToken(host);
  } catch (e) {
  }
  delete supMemTokens[host];
}
async function supHttp(path, opts) {
  const o = opts || {};
  const headers = Object.assign(
    {},
    o.headers || {},
    { "Content-Type": "application/json" }
  );
  const tok = supStoredToken(location.host);
  if (tok) headers[SUP_TOKEN_HEADER] = tok;
  const r = await _rawFetch(path, {
    method: o.method || "GET",
    headers,
    body: o.body === void 0 ? void 0 : JSON.stringify(o.body)
  });
  let data = null;
  try {
    data = await r.json();
  } catch (e) {
  }
  return { status: r.status, ok: r.ok, data };
}
function supIsTailscaleHost(h) {
  const m = /^100\.(\d{1,3})\./.exec(String(h || ""));
  if (!m) return false;
  const n = Number(m[1]);
  return n >= 64 && n <= 127;
}
function supTransportLine(o) {
  if (o.protocol === "https:")
    return "Protected by HTTPS with the desktop's own certificate, plus your pairing token. The desktop's Pair panel shows the certificate fingerprint.";
  if (supIsTailscaleHost(o.hostname))
    return "Protected by Tailscale, which encrypts the path between your two devices itself, plus your pairing token. The desktop is serving plain HTTP, which is safe on this path because Tailscale carries it.";
  return "Protected by your pairing token only. This is plain HTTP on your own network, so anyone on this network could watch the traffic. Prefer the desktop's HTTPS address or a Tailscale address for anything sensitive.";
}
function remoteTaskDisplayState(rec, nowMs) {
  const stored = rec && rec.status;
  if (stored === "running" || stored === "waiting-approval") {
    const upd = Date.parse(rec.updatedAt || "");
    const fresh = isFinite(upd) && nowMs - upd < SUP_REMOTE_FRESH_MS;
    if (!fresh)
      return {
        word: "interrupted",
        live: false,
        wasWaiting: stored === "waiting-approval"
      };
    return {
      word: stored === "running" ? "running" : "waiting for approval",
      live: true,
      wasWaiting: stored === "waiting-approval"
    };
  }
  return {
    word: String(stored || "unknown"),
    live: false,
    wasWaiting: false
  };
}
function supValidCode(v) {
  return /^\d{6}$/.test(String(v || "").trim());
}
function supCleanFollowup(v) {
  return String(v || "").replace(/\s+/g, " ").trim().slice(0, 2e3);
}
function supFmtTime(iso) {
  const d = new Date(iso || "");
  if (isNaN(d.getTime())) return String(iso || "");
  try {
    return d.toLocaleString();
  } catch (e) {
    return String(iso || "");
  }
}
function supEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== void 0) el.textContent = text;
  return el;
}
async function openSupervisionPanel() {
  hideTools();
  const detail = $("supBody");
  detail.textContent = "";
  $("supMsg").textContent = "";
  $("supervisionPanel").classList.remove("hidden");
  await renderSupClient();
}
async function renderSupClient() {
  const box = $("supBody");
  const msg = $("supMsg");
  box.textContent = "";
  if (!supClientContext()) {
    box.appendChild(supEl(
      "div",
      "dim",
      "Nothing to supervise from here: this page is running on the device itself. Supervision starts on a phone that opened a desktop in pair mode. On the desktop, the Pair panel holds the Allow phone pairing switch."
    ));
    return;
  }
  box.appendChild(supEl(
    "div",
    "dim",
    "Desktop: " + location.host
  ));
  box.appendChild(supEl(
    "div",
    "dim",
    supTransportLine({
      protocol: location.protocol,
      hostname: location.hostname
    })
  ));
  if (!supStoredToken(location.host)) {
    renderSupPairForm(box);
    return;
  }
  const probe = await supHttp("/api/tasks");
  if (!probe.ok) {
    supClearToken(location.host);
    msg.textContent = "This phone is not paired with this desktop anymore (the pairing was revoked, or phone pairing is off there).";
    renderSupPairForm(box);
    return;
  }
  let asName = "";
  try {
    const st = await supHttp(
      "/api/supervision/status"
    );
    if (st.ok && st.data && st.data.paired)
      asName = st.data.device.name || "";
  } catch (e) {
  }
  msg.textContent = "Paired" + (asName ? " as " + asName : "") + ".";
  await renderSupPaired(box, probe.data);
}
function renderSupPairForm(box) {
  const form = supEl("div", "supPairForm");
  form.appendChild(supEl(
    "div",
    "dim",
    "Pair this phone: on the desktop, open the Pair panel, turn on Allow phone pairing, and show a pairing code. Type that code here. It works once and lives for five minutes."
  ));
  const name = document.createElement("input");
  name.id = "supPairName";
  name.type = "text";
  name.value = "Phone";
  name.maxLength = 60;
  name.placeholder = "This phone's name";
  form.appendChild(name);
  const code = document.createElement("input");
  code.id = "supPairCode";
  code.type = "text";
  code.inputMode = "numeric";
  code.maxLength = 6;
  code.placeholder = "6-digit pairing code";
  form.appendChild(code);
  const err = supEl("div", "dim");
  err.id = "supPairErr";
  form.appendChild(err);
  const btn = document.createElement("button");
  btn.id = "supPairBtn";
  btn.textContent = "Pair this phone";
  btn.onclick = async () => {
    const v = code.value.trim();
    if (!supValidCode(v)) {
      err.textContent = "The code is six digits, as shown on the desktop.";
      return;
    }
    btn.disabled = true;
    try {
      const r = await supHttp(
        "/api/supervision/join",
        {
          method: "POST",
          body: {
            code: v,
            name: name.value.trim() || "Phone"
          }
        }
      );
      if (!r.ok || !r.data || !r.data.token) {
        err.textContent = r.data && r.data.error || "Pairing failed.";
        btn.disabled = false;
        return;
      }
      const where = supStoreToken(
        location.host,
        r.data.token
      );
      $("supMsg").textContent = where === "keystore" ? "Paired. The pairing token is stored in this phone's secure store." : "Paired. This browser has no secure store for the token, so the pairing lasts only until this tab closes.";
      await renderSupClient();
    } catch (e) {
      err.textContent = "Could not reach the desktop. Check the address and the network, then try again.";
      btn.disabled = false;
    }
  };
  form.appendChild(btn);
  box.appendChild(form);
}
async function renderSupPaired(box, tasksData) {
  const refresh = document.createElement("button");
  refresh.id = "supRefreshBtn";
  refresh.textContent = "\u21BB Refresh";
  refresh.onclick = () => renderSupClient();
  box.appendChild(refresh);
  const unpair = document.createElement("button");
  unpair.id = "supUnpairBtn";
  unpair.textContent = "Unpair this phone";
  unpair.onclick = async () => {
    try {
      await supHttp(
        "/api/supervision/unpair",
        { method: "POST", body: {} }
      );
    } catch (e) {
    }
    supClearToken(location.host);
    $("supMsg").textContent = "Unpaired. The desktop has revoked this phone's token.";
    await renderSupClient();
  };
  box.appendChild(unpair);
  const apHead = supEl(
    "h4",
    null,
    "Approvals waiting on the desktop"
  );
  box.appendChild(apHead);
  const apBox = supEl("div", "supApprovals");
  apBox.appendChild(supEl("div", "dim", "Loading\u2026"));
  box.appendChild(apBox);
  const tHead = supEl("h4", null, "Desktop tasks");
  box.appendChild(tHead);
  const tBox = supEl("div", "supTasks");
  tBox.appendChild(supEl("div", "dim", "Loading\u2026"));
  box.appendChild(tBox);
  try {
    const ap = await supHttp("/api/approve/list");
    apBox.textContent = "";
    const items = ap.data && ap.data.items || [];
    if (!items.length)
      apBox.appendChild(supEl(
        "div",
        "dim",
        "Nothing is waiting."
      ));
    for (const it of items)
      apBox.appendChild(supApprovalRow(it));
    const results = ap.data && ap.data.results || [];
    for (const r of results.slice(-3).reverse()) {
      apBox.appendChild(supEl(
        "div",
        "dim",
        "Decided: " + r.decision + " \xB7 " + (r.executed ? "the desktop ran it" : "nothing ran")
      ));
    }
  } catch (e) {
    apBox.textContent = "";
    apBox.appendChild(supEl(
      "div",
      "dim",
      "Could not load the approval queue."
    ));
  }
  try {
    const t = tasksData ? { ok: true, data: tasksData } : await supHttp("/api/tasks");
    tBox.textContent = "";
    const tasks = t.data && t.data.tasks || [];
    if (!tasks.length)
      tBox.appendChild(supEl(
        "div",
        "dim",
        "No task records on this desktop yet."
      ));
    for (const s of tasks)
      tBox.appendChild(supTaskRow(s));
  } catch (e) {
    tBox.textContent = "";
    tBox.appendChild(supEl(
      "div",
      "dim",
      "Could not load the desktop's tasks."
    ));
  }
}
function supApprovalRow(it) {
  const row = supEl("div", "supApRow");
  row.appendChild(supEl(
    "div",
    "supApAction",
    it.action || it.summary || "Approval"
  ));
  if (it.summary && it.summary !== it.action)
    row.appendChild(supEl("div", "dim", it.summary));
  const btns = supEl("div", "supApBtns");
  const mk = (label, decision) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = async () => {
      b.disabled = true;
      try {
        const r = await supHttp(
          "/api/approve/decide",
          {
            method: "POST",
            body: { id: it.id, decision }
          }
        );
        if (r.ok && r.data) {
          $("supMsg").textContent = decision === "approve" ? "Approved on the desktop." + (r.data.executed ? " It ran there: " + String(r.data.output || "").slice(0, 200) : "") : "Denied on the desktop. Nothing ran.";
        } else {
          $("supMsg").textContent = r.data && r.data.error || "The desktop refused that decision.";
        }
      } catch (e) {
        $("supMsg").textContent = "Could not reach the desktop to record the decision.";
      }
      await renderSupClient();
    };
    return b;
  };
  btns.appendChild(mk("\u2713 Approve", "approve"));
  btns.appendChild(mk("\u2715 Deny", "deny"));
  row.appendChild(btns);
  return row;
}
function supTaskRow(s) {
  const row = supEl("div", "taskRow");
  const disp = remoteTaskDisplayState(s, Date.now());
  row.appendChild(supEl(
    "span",
    "taskRowTitle",
    s.title || s.id
  ));
  row.appendChild(supEl(
    "span",
    "taskRowState",
    " " + disp.word + " \xB7 updated " + supFmtTime(s.updatedAt)
  ));
  row.onclick = () => renderSupTaskDetail(s);
  return row;
}
async function renderSupTaskDetail(s) {
  const box = $("supBody");
  box.textContent = "";
  const back = document.createElement("button");
  back.textContent = "\u2190 All tasks";
  back.onclick = () => renderSupClient();
  box.appendChild(back);
  box.appendChild(supEl(
    "h4",
    null,
    s.title || s.id
  ));
  const [one, rev] = await Promise.all([
    supHttp("/api/tasks?id=" + encodeURIComponent(s.id)).catch(() => null),
    supHttp("/api/supervision/review?taskId=" + encodeURIComponent(s.id)).catch(() => null)
  ]);
  const rec = one && one.data && one.data.record || s;
  const disp = remoteTaskDisplayState(
    rec,
    Date.now()
  );
  const lines = [
    ["Status", disp.word + (disp.live ? " (the run is live on the desktop)" : "")],
    ["Updated", supFmtTime(rec.updatedAt)],
    ["Goal", rec.goal || ""],
    ["Steps", String((rec.steps || {}).count || 0) + ((rec.steps || {}).lastLabel ? " \xB7 last: " + rec.steps.lastLabel : "")],
    ["Approvals", "asked " + ((rec.approvals || {}).asked || 0) + " \xB7 allowed " + ((rec.approvals || {}).allowed || 0) + " \xB7 denied " + ((rec.approvals || {}).denied || 0)]
  ];
  for (const [k, v] of lines) {
    const d = supEl("div", "supLine");
    d.appendChild(supEl("span", "dim", k + ": "));
    d.appendChild(document.createTextNode(v));
    box.appendChild(d);
  }
  const files = rev && rev.data && rev.data.files || [];
  box.appendChild(supEl("h4", null, "Changes"));
  if (rev && rev.data && rev.data.run && rev.data.run.summary)
    box.appendChild(supEl(
      "div",
      "dim",
      rev.data.run.summary
    ));
  if (!files.length) {
    const kept = rec.payload && rec.payload.filesChanged || [];
    if (kept.length)
      for (const f of kept)
        box.appendChild(supEl(
          "div",
          "supLine",
          (f.kind || "changed") + " \xB7 " + (f.path || "")
        ));
    else
      box.appendChild(supEl(
        "div",
        "dim",
        "No changes recorded for this task."
      ));
  }
  for (const f of files) {
    box.appendChild(supEl(
      "div",
      "supLine",
      (f.kind || "changed") + " \xB7 " + (f.path || "")
    ));
    if (f.diff) {
      const pre = supEl("pre", "supDiff", f.diff);
      box.appendChild(pre);
    } else {
      box.appendChild(supEl(
        "div",
        "dim",
        "No before-copy was kept for this file, so there is no diff to show."
      ));
    }
  }
  const fus = rec.payload && rec.payload.followups || [];
  box.appendChild(supEl("h4", null, "Follow-ups"));
  const fuBox = supEl("div", "supFollowups");
  if (!fus.length)
    fuBox.appendChild(supEl(
      "div",
      "dim",
      "None yet."
    ));
  for (const fu of fus) {
    fuBox.appendChild(supEl(
      "div",
      "supLine",
      supFmtTime(fu.at) + " \xB7 " + (fu.from || "") + ": " + (fu.text || "")
    ));
  }
  box.appendChild(fuBox);
  const ta = document.createElement("textarea");
  ta.id = "supFollowupText";
  ta.rows = 3;
  ta.placeholder = "Leave a follow-up for this task. If its run is live on the desktop, the run reads it at its next step.";
  box.appendChild(ta);
  const send = document.createElement("button");
  send.id = "supFollowupBtn";
  send.textContent = "Send follow-up";
  send.onclick = async () => {
    const text = supCleanFollowup(ta.value);
    if (!text) {
      $("supMsg").textContent = "Write the follow-up first.";
      return;
    }
    send.disabled = true;
    try {
      const r = await supHttp(
        "/api/supervision/followup",
        {
          method: "POST",
          body: { taskId: rec.id, text }
        }
      );
      if (r.ok) {
        $("supMsg").textContent = "Follow-up saved on the task record.";
        await renderSupTaskDetail(
          Object.assign(
            {},
            s,
            { updatedAt: (/* @__PURE__ */ new Date()).toISOString() }
          )
        );
      } else {
        $("supMsg").textContent = r.data && r.data.error || "The desktop refused the follow-up.";
        send.disabled = false;
      }
    } catch (e) {
      $("supMsg").textContent = "Could not reach the desktop.";
      send.disabled = false;
    }
  };
  box.appendChild(send);
}
async function renderSupPairSection(box) {
  const head = supEl(
    "div",
    "dim",
    "Phone supervision: a paired phone can watch this desktop's tasks, review what a run changed, decide its waiting approvals (this desktop does the work), and leave follow-ups on tasks. It opens nothing else in the IDE."
  );
  box.appendChild(head);
  const body = supEl("div", "supPairSection");
  box.appendChild(body);
  let st = null;
  try {
    const r = await _rawFetch(
      "/api/supervision/status"
    );
    if (r.ok) st = await r.json();
  } catch (e) {
  }
  if (!st) {
    body.appendChild(supEl(
      "div",
      "dim",
      "Phone supervision is set up on the desktop itself; this device is a guest here."
    ));
    return;
  }
  const tgl = supEl(
    "div",
    "findRow",
    (st.enabled ? "\u23F8 Allow phone pairing: ON" : "\u25B6 Allow phone pairing: OFF") + " - tap to switch"
  );
  tgl.onclick = async () => {
    await supHttp(
      "/api/supervision/enable",
      {
        method: "POST",
        body: { enabled: !st.enabled }
      }
    );
    openPair();
  };
  body.appendChild(tgl);
  body.appendChild(supEl(
    "div",
    "dim",
    st.tls ? "This desktop serves its network addresses over HTTPS with its own certificate, so supervision traffic is encrypted on the network. A Tailscale address encrypts the path itself too." : "This desktop is serving plain HTTP right now. On your own LAN that means trusting the network; a Tailscale address encrypts the path between the two devices itself."
  ));
  body.appendChild(supEl(
    "div",
    "dim",
    "Nothing leaves your two devices: no account, no cloud relay."
  ));
  if (st.enabled) {
    const codeRow = supEl(
      "div",
      "findRow",
      "Show a one-time pairing code"
    );
    const codeOut = supEl("div", "dim");
    codeRow.onclick = async () => {
      const r = await supHttp(
        "/api/supervision/code",
        { method: "POST", body: {} }
      );
      codeOut.textContent = r.ok && r.data ? "Pairing code: " + r.data.code + " - type it on the phone in Tools, Desktop supervision. It works once, for the next five minutes, and five wrong tries end it." : "Could not make a code: " + (r.data && r.data.error || "unknown");
    };
    body.appendChild(codeRow);
    body.appendChild(codeOut);
  }
  for (const d of st.devices || []) {
    body.appendChild(supEl(
      "div",
      "dim",
      "\u{1F4F1} " + (d.name || "Phone") + " \xB7 paired " + supFmtTime(d.pairedAt) + " \xB7 last seen " + supFmtTime(d.lastSeen)
    ));
    const un = supEl(
      "div",
      "findRow",
      "Unpair " + (d.name || "Phone")
    );
    un.onclick = async () => {
      await supHttp(
        "/api/supervision/unpair",
        {
          method: "POST",
          body: { deviceId: d.id }
        }
      );
      openPair();
    };
    body.appendChild(un);
  }
  if ((st.devices || []).length) {
    const all = supEl(
      "div",
      "findRow",
      "Unpair all phones"
    );
    all.onclick = async () => {
      await supHttp(
        "/api/supervision/unpair",
        { method: "POST", body: { all: true } }
      );
      openPair();
    };
    body.appendChild(all);
  }
}
try {
  window.__ghostSupervisionClient = {
    supClientContext,
    supClientForced,
    supTransportLine,
    supIsTailscaleHost,
    remoteTaskDisplayState,
    supValidCode,
    supCleanFollowup,
    supStoredToken,
    supStoreToken,
    supClearToken,
    SUP_REMOTE_FRESH_MS
  };
} catch (e) {
}
var agentApprovalEl = null;
function focusPendingApproval() {
  if (!agentApprovalEl) return;
  const vc = $("viewChat");
  if (vc) vc.click();
  try {
    agentApprovalEl.scrollIntoView(
      { block: "center" }
    );
  } catch (e) {
  }
}
function pollApprovalOpen() {
  try {
    if (window.GhostNative && window.GhostNative.takeApprovalOpen && window.GhostNative.takeApprovalOpen())
      focusPendingApproval();
  } catch (e) {
  }
}
window.__ghostApprovalFocus = focusPendingApproval;
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) pollApprovalOpen();
});
setTimeout(pollApprovalOpen, 1500);
function focusCompletion(kind) {
  if (kind === "models") {
    openModelsPanel();
    return;
  }
  if (kind === "agent" || kind === "plan" || kind === "tests") {
    const vc = $("viewChat");
    if (vc) vc.click();
  }
}
function pollCompletionOpen() {
  try {
    if (window.GhostNative && window.GhostNative.takeCompletionOpen) {
      const kind = window.GhostNative.takeCompletionOpen();
      if (kind) focusCompletion(kind);
    }
  } catch (e) {
  }
}
window.__ghostCompletionFocus = focusCompletion;
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) pollCompletionOpen();
});
setTimeout(pollCompletionOpen, 1600);
function taskOriginWord(rec) {
  return rec && rec.createdBy === "android" ? "Android" : "Desktop";
}
async function refreshTasksList() {
  const list = $("tasksList");
  let d = null;
  try {
    d = await getJson("/api/tasks");
  } catch (e) {
  }
  list.textContent = "";
  const tasks = d && d.tasks || null;
  if (!tasks) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = "Task records unavailable.";
    list.appendChild(el);
    return;
  }
  if (!tasks.length) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = "No task records yet. One is saved each time an agent or plan run ends, and imported records land here too.";
    list.appendChild(el);
    return;
  }
  for (const t of tasks) {
    const row = document.createElement("div");
    row.className = "taskRow";
    const title = document.createElement("div");
    title.className = "taskRowTitle";
    title.textContent = (t.kind === "plan" ? "\u{1F4DD} " : t.kind === "note" ? "\u{1F5D2} " : "\u{1F916} ") + t.title;
    const meta = document.createElement("div");
    meta.className = "taskRowMeta";
    const disp = taskDisplayState(t, supLiveTask());
    meta.textContent = disp.word + " \xB7 from " + taskOriginWord(t) + " \xB7 " + (t.updatedAt || "") + " \xB7 " + t.steps + " step(s)";
    row.appendChild(title);
    row.appendChild(meta);
    row.onclick = () => showTaskDetail(t.id);
    list.appendChild(row);
  }
}
async function openTasksPanel() {
  hideTools();
  const detail = $("taskDetail");
  detail.classList.add("hidden");
  detail.textContent = "";
  $("tasksMsg").textContent = "";
  const list = $("tasksList");
  list.textContent = "";
  const wait = document.createElement("div");
  wait.className = "dim";
  wait.textContent = "Loading task records\u2026";
  list.appendChild(wait);
  $("tasksPanel").classList.remove("hidden");
  await refreshTasksList();
}
function taskDetailLine(parent, label, value) {
  if (value === null || value === void 0 || value === "") return;
  const el = document.createElement("div");
  el.textContent = label + ": " + value;
  parent.appendChild(el);
}
async function showTaskDetail(id) {
  const detail = $("taskDetail");
  detail.textContent = "";
  detail.classList.remove("hidden");
  const wait = document.createElement("div");
  wait.className = "dim";
  wait.textContent = "Loading\u2026";
  detail.appendChild(wait);
  let d = null;
  try {
    d = await getJson("/api/tasks?id=" + encodeURIComponent(id));
  } catch (e) {
  }
  detail.textContent = "";
  if (!d || d.error || !d.record) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = "That record could not be read" + (d && d.error ? ": " + d.error : ".");
    detail.appendChild(el);
    return;
  }
  const rec = d.record;
  const disp = taskDisplayState(rec, supLiveTask());
  const title = document.createElement("div");
  title.className = "taskRowTitle";
  title.textContent = rec.title;
  detail.appendChild(title);
  const meta = document.createElement("div");
  meta.className = "taskRowMeta";
  meta.textContent = rec.kind + " \xB7 " + disp.word + " \xB7 created on " + taskOriginWord(rec);
  detail.appendChild(meta);
  if (rec.goal) {
    const goal = document.createElement("div");
    goal.className = "taskGoal";
    goal.textContent = rec.goal;
    detail.appendChild(goal);
  }
  taskDetailLine(
    detail,
    "Budget",
    rec.budget ? rec.budget.stepCap + " steps" : null
  );
  if (rec.approvals)
    taskDetailLine(
      detail,
      "Approvals",
      rec.approvals.asked + " asked, " + rec.approvals.allowed + " allowed, " + rec.approvals.denied + " denied"
    );
  if (rec.steps)
    taskDetailLine(
      detail,
      "Steps",
      rec.steps.count + (rec.steps.lastLabel ? " (last: " + rec.steps.lastLabel + ")" : "")
    );
  taskDetailLine(detail, "Checkpoint", rec.checkpoint);
  taskDetailLine(detail, "Plan file", rec.planPath);
  taskDetailLine(detail, "Created", rec.createdAt);
  taskDetailLine(detail, "Updated", rec.updatedAt);
  const prov = rec.provenance && rec.provenance.importedFrom;
  if (prov)
    taskDetailLine(
      detail,
      "Imported from",
      "a " + (prov.platform === "android" ? "Android" : "Desktop") + " record (" + prov.id + ") on " + prov.at
    );
  const arc = rec.payload && rec.payload.arc;
  if (Array.isArray(arc) && arc.length > 1)
    taskDetailLine(
      detail,
      "History",
      arc.map((e) => e.status).join(" \u2192 ")
    );
  const fus = rec.payload && rec.payload.followups;
  if (Array.isArray(fus) && fus.length)
    for (const fu of fus)
      taskDetailLine(
        detail,
        "Follow-up",
        supFmtTime(fu.at) + " \xB7 " + (fu.from || "") + ": " + (fu.text || "")
      );
  const btns = document.createElement("div");
  if (disp.interrupted) {
    const note = document.createElement("div");
    note.className = "taskRecordOnly";
    note.textContent = "Interrupted. This run was marked " + (disp.wasWaiting ? "waiting for an approval" : "running") + " when the app last saved it, but no run is live now: the app was closed or Android stopped it. Last updated " + rec.updatedAt + ".";
    detail.appendChild(note);
    const life = document.createElement("div");
    life.className = "taskRecordOnly";
    life.textContent = "If Android closes the app, a run stops safely at its last saved step and can be resumed from there.";
    detail.appendChild(life);
    if (rec.payload && rec.payload.contextPath) {
      const rb = document.createElement("button");
      rb.id = "taskResumeBtn";
      rb.textContent = "\u25B6 Resume this task";
      rb.onclick = () => resumeTaskFromRecord(rec);
      btns.appendChild(rb);
    } else {
      const no = document.createElement("div");
      no.className = "taskRecordOnly";
      no.textContent = "Resume is not available for this record: no run context was saved for it.";
      detail.appendChild(no);
    }
  } else {
    const note = document.createElement("div");
    note.className = "taskRecordOnly";
    note.textContent = supLiveTask() && rec.id === supLiveTask() ? "This run is live now. Its record is being written as it goes." : "Record only. This run has ended, and the record is its history.";
    detail.appendChild(note);
  }
  const exp = document.createElement("button");
  exp.textContent = "\u2B07 Export this record";
  exp.onclick = () => exportTaskRecord(rec);
  const back = document.createElement("button");
  back.textContent = "Back to the list";
  back.onclick = () => {
    detail.classList.add("hidden");
    detail.textContent = "";
  };
  btns.appendChild(exp);
  btns.appendChild(back);
  detail.appendChild(btns);
}
async function resumeTaskFromRecord(rec) {
  const msg = $("tasksMsg");
  if (agentRunning) {
    msg.textContent = "An agent task is already running. Finish or stop it before resuming this one.";
    return;
  }
  let ctx = null;
  try {
    const r = await fetch("/api/file?path=" + encodeURIComponent(rec.payload.contextPath));
    const d = await r.json();
    if (!d.error && d.content)
      ctx = JSON.parse(d.content);
  } catch (e) {
  }
  const err = validateRunContext(ctx, rec.id);
  if (err) {
    msg.textContent = "Cannot resume: " + err + ".";
    return;
  }
  const b = resumeBudget(rec);
  if (b.remaining <= 0) {
    msg.textContent = "Cannot resume: the step budget for this task is used up (" + b.used + " of " + b.cap + " steps). Start a new task to continue the work.";
    return;
  }
  $("tasksPanel").classList.add("hidden");
  addMsg("SYSTEM", "\u25B6 Resuming the interrupted task: " + rec.title + " (" + b.used + " step(s) already taken, " + b.remaining + " left in its budget). The agent is briefed with a summary of the earlier segment, not a replay.");
  runAgent(rec.goal, {
    plan: ctx.plan || "",
    todos: ctx.todos || [],
    staged: ctx.staged || {},
    deletions: ctx.deletions || [],
    resumeOf: { rec, context: ctx }
  });
}
function exportTaskRecord(rec) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(
    [JSON.stringify(rec, null, 1)],
    { type: "application/json" }
  ));
  a.download = rec.id + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4e3);
}
$("tasksClose").onclick = () => $("tasksPanel").classList.add("hidden");
$("supervisionClose").onclick = () => $("supervisionPanel").classList.add("hidden");
$("taskImportBtn").onclick = () => $("taskImportFile").click();
$("taskImportFile").onchange = async (ev) => {
  const f = ev.target.files && ev.target.files[0];
  ev.target.value = "";
  if (!f) return;
  const msg = $("tasksMsg");
  let rec = null;
  try {
    rec = JSON.parse(await f.text());
  } catch (e) {
    msg.textContent = "That file is not a task record: it is not JSON.";
    return;
  }
  const err = validateTaskRecord(rec, f.size);
  if (err) {
    msg.textContent = "That file is not a task record: " + err + ".";
    return;
  }
  const copy = taskImportCopy(
    rec,
    makeTaskId(
      /* @__PURE__ */ new Date(),
      Math.random().toString(36).slice(2, 8)
    ),
    (/* @__PURE__ */ new Date()).toISOString()
  );
  let d = null;
  try {
    d = await postJson("/api/tasks", copy);
  } catch (e) {
  }
  if (!d || d.error) {
    msg.textContent = "Import failed: " + (d && d.error || "the server did not answer.");
    return;
  }
  msg.textContent = "Imported as " + copy.id + " (from " + rec.id + ").";
  await refreshTasksList();
};
function agentPolicy() {
  try {
    return localStorage.getItem("ghostide-agent-policy") || "each";
  } catch (e) {
    return "each";
  }
}
function parseAgent3Action(reply) {
  const text = reply || "";
  let m = text.match(/^\s*REVERSE\s+(\S+)\s*$/m);
  if (m) return { type: "reverse", path: m[1] };
  m = text.match(/^\s*ECO\s+(\S+)\s*$/m);
  if (m) return { type: "eco", tool: m[1].toLowerCase() };
  if (/^\s*VERIFY\s*$/m.test(text)) return { type: "verify" };
  if (/^\s*CONTEXT\s*$/m.test(text)) return { type: "context" };
  m = text.match(/^\s*TEST(?:\s+(\S+))?\s*$/m);
  if (m) return { type: "test", path: m[1] || "" };
  m = text.match(/^\s*GIT\s+(status|diff|log|branches|stash|tags)\s*$/im);
  if (m) return { type: "git", what: m[1].toLowerCase() };
  m = text.match(/^\s*EXPLORE\s+(.+)$/m);
  if (m) return { type: "explore", question: m[1].trim() };
  m = text.match(/^\s*NOTE\s+(.+)$/m);
  if (m) return { type: "note", text: m[1].trim() };
  m = text.match(/^\s*MCP\s+(\S+)\s+(\S+)(?:\s+(\{[\s\S]*\}))?\s*$/m);
  if (m) {
    let args = {};
    if (m[3]) {
      try {
        args = JSON.parse(m[3]);
      } catch (e) {
        return {
          type: "mcp",
          server: m[1],
          tool: m[2],
          argsError: true
        };
      }
    }
    return { type: "mcp", server: m[1], tool: m[2], args };
  }
  return null;
}
function parseAgentActionFull(reply) {
  return parseAgent3Action(reply) || parseAgent2Action(reply);
}
var AGENT_BATCHABLE = [
  "read",
  "search",
  "semantic",
  "list",
  "todo",
  "stepdone",
  "reverse",
  "eco",
  "git",
  "context"
];
var AGENT_BATCH_BLOCK = /^\s*(WRITE|EDIT|RUN|DELETE|DONE|ASK|CHECK|VERIFY|TEST|MCP|EXPLORE|NOTE)\b/;
function parseAgentLine(line) {
  const t = (line || "").trim();
  if (!t) return null;
  if (AGENT_BATCH_BLOCK.test(t)) return { type: "__block" };
  let m;
  if (m = t.match(/^READ\s+(\S+)$/))
    return { type: "read", path: m[1] };
  if (m = t.match(/^SEARCH\s+(.+)$/))
    return { type: "search", query: m[1].trim() };
  if (m = t.match(/^SEMANTIC\s+(.+)$/))
    return { type: "semantic", query: m[1].trim() };
  if (m = t.match(/^LIST(?:\s+(\S+))?$/))
    return { type: "list", path: m[1] || "" };
  if (m = t.match(/^TODO\s+(.+)$/))
    return { type: "todo", text: m[1].trim() };
  if (m = t.match(/^STEP_DONE\s+(.+)$/))
    return { type: "stepdone", text: m[1].trim() };
  if (m = t.match(/^REVERSE\s+(\S+)$/))
    return { type: "reverse", path: m[1] };
  if (m = t.match(/^ECO\s+(\S+)$/))
    return { type: "eco", tool: m[1].toLowerCase() };
  if (m = t.match(/^GIT\s+(status|diff|log|branches|stash|tags)$/i))
    return { type: "git", what: m[1].toLowerCase() };
  if (/^CONTEXT$/.test(t)) return { type: "context" };
  return null;
}
function parseAgentBatch(reply, allowed) {
  const ok = allowed || AGENT_BATCHABLE;
  const text = reply || "";
  if (text.includes("```")) return [];
  const acts = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const a = parseAgentLine(line);
    if (!a) continue;
    if (a.type === "__block" || !ok.includes(a.type))
      return [];
    acts.push(a);
  }
  return acts.length > 1 ? acts : [];
}
async function agentToolText(act) {
  try {
    if (act.type === "context") {
      let map = "";
      try {
        map = await getRepoMap();
      } catch (e) {
      }
      return "Repo map (GhostAtlas):\n" + (map ? map.slice(0, 8e3) : "(no repo map available for this workspace)");
    }
    if (act.type === "mcp") {
      if (act.argsError)
        return "MCP " + act.server + " " + act.tool + ": the arguments were not valid JSON. Reply with MCP <server> <tool> followed by one JSON object.";
      const d = await postJson(
        "/api/mcp/call",
        {
          server: act.server,
          tool: act.tool,
          arguments: act.args || {}
        }
      );
      if (d.error)
        return "MCP " + act.server + "." + act.tool + " failed: " + d.error;
      return "MCP " + act.server + "." + act.tool + (d.isError ? " returned an error" : " result") + ":\n" + (d.text || JSON.stringify(d)).slice(0, 6e3);
    }
    if (act.type === "reverse") {
      const d = await postJson(
        "/api/ghostre/run",
        { path: act.path }
      );
      if (d.error)
        return "REVERSE failed for " + act.path + ": " + d.error;
      return "GhostRE inspection of " + act.path + ":\n" + (d.output || "").slice(0, 6e3);
    }
    if (act.type === "eco") {
      if (act.tool !== "ghostindex" && act.tool !== "ghostdeps")
        return "ECO " + act.tool + ": that tool has no agent runner. From the agent you can run: ECO ghostindex, ECO ghostdeps. (The Ecosystem panel runs the rest.)";
      const d = await postJson(
        "/api/eco/run",
        { tool: act.tool }
      );
      if (d.error)
        return "ECO " + act.tool + " failed: " + d.error;
      return act.tool + " report:\n" + (d.output || "").slice(0, 6e3);
    }
    if (act.type === "git") {
      if (act.what === "status") {
        const r2 = await fetch("/api/git/status");
        const d2 = await r2.json();
        if (!d2.repo)
          return "GIT status: not a git repo (" + (d2.error || "no repo") + ").";
        return "GIT status on branch " + (d2.branch || "?") + ": " + (d2.changes.length ? d2.changes.map((c) => c.path + " (" + (c.index === "?" ? "untracked" : "changed") + ")").join(", ") : "clean, nothing changed.");
      }
      if (act.what === "diff") {
        const r2 = await fetch("/api/git/diff-all");
        const d2 = await r2.json();
        return "GIT diff vs HEAD:\n" + (d2.diff ? d2.diff.slice(0, 6e3) : "(no uncommitted changes)");
      }
      if (act.what === "stash") {
        const r2 = await fetch("/api/git/stash");
        const d2 = await r2.json();
        return "Stash entries:\n" + ((d2.entries || []).map((e) => e.ref + " " + e.message).join("\n") || "(nothing stashed)");
      }
      if (act.what === "tags") {
        const r2 = await fetch("/api/git/tags");
        const d2 = await r2.json();
        return "Tags:\n" + ((d2.tags || []).map((t) => t.name + " -> " + (t.target || "?")).join("\n") || "(no tags)");
      }
      if (act.what === "branches") {
        const r2 = await fetch("/api/git/branches");
        const d2 = await r2.json();
        return "Branches:\n" + ((d2.branches || []).map((b) => (b.current ? "* " : "  ") + b.name).join("\n") || "(none)");
      }
      const r = await fetch("/api/git/log");
      const d = await r.json();
      return "Recent commits:\n" + ((d.commits || []).slice(0, 15).map((c) => c.hash + " " + c.subject).join("\n") || "(none)");
    }
    if (act.type === "verify") {
      const d = await postJson("/api/verify/run", {});
      if (d.error) return "VERIFY failed: " + d.error;
      const probs = (d.checks.problems || []).slice(0, 10).map((p) => "\u26A0 " + p.path + ":" + (p.line || 1) + " " + (p.message || "")).join("\n");
      return "Verify pipeline: evidence level " + d.evidence.level + "; " + d.checks.checked + " checked, " + d.checks.problems.length + " problem(s); tests " + d.tests.passed + "/" + d.tests.total + " passed." + (probs ? "\nProblems:\n" + probs : "") + "\nReport:\n" + (d.report || "").slice(0, 5e3);
    }
    if (act.type === "test") {
      const d = await postJson(
        "/api/tests/run",
        act.path ? { path: act.path } : {}
      );
      if (d.error) return "TEST failed: " + d.error;
      const fails = (d.results || []).filter((x) => x.status !== "pass").slice(0, 20).map((x) => "\u2717 " + x.name + " (" + x.file + (x.line ? ":" + x.line : "") + ")" + (x.message ? " - " + String(x.message).slice(0, 160) : "")).join("\n");
      return "Tests: " + d.passed + " passed, " + d.failed + " failed (" + d.ms + " ms)." + (fails ? "\nFailures:\n" + fails : "");
    }
  } catch (e) {
    return "Tool call failed: " + e;
  }
  return "Unknown tool action.";
}
window.__ghostParseAgent3 = parseAgent3Action;
window.__ghostParseAgentBatch = parseAgentBatch;
var agentPolicySel = $("agentPolicySel");
if (agentPolicySel) {
  agentPolicySel.value = agentPolicy();
  agentPolicySel.onchange = () => {
    try {
      localStorage.setItem(
        "ghostide-agent-policy",
        agentPolicySel.value
      );
    } catch (e) {
    }
  };
}
var agentPillPauseBtn = $("agentPillPause");
if (agentPillPauseBtn)
  agentPillPauseBtn.onclick = () => {
    agentPause = !agentPause;
    agentPillPauseBtn.textContent = agentPause ? "\u25B6" : "\u23F8";
    agentPillStep(agentPause ? "\u23F8 Agent paused - tap \u25B6 to resume" : "\u{1F916} Agent working\u2026");
  };
var agentPillStopBtn = $("agentPillStop");
if (agentPillStopBtn)
  agentPillStopBtn.onclick = () => {
    agentStop = true;
  };
var agentPillTxtEl = $("agentPillTxt");
if (agentPillTxtEl)
  agentPillTxtEl.onclick = () => {
    const vc = $("viewChat");
    if (vc) vc.click();
  };
var agentStepsSel = $("agentStepsSel");
if (agentStepsSel) {
  agentStepsSel.value = String(agentStepCap());
  agentStepsSel.onchange = () => {
    settings.agentMaxSteps = Number(agentStepsSel.value) || 50;
    settings.agentStepsChosen = true;
    saveSettings();
  };
}
applyAgentStepsPhoneNote();
var agentRepairSel = $("agentRepairSel");
if (agentRepairSel) {
  agentRepairSel.value = String(settings.agentRepairRounds ?? 3);
  agentRepairSel.onchange = () => {
    settings.agentRepairRounds = Number(agentRepairSel.value);
    saveSettings();
  };
}
function agentTodosSave(todos) {
  try {
    localStorage.setItem(
      "ghostide-agent2-todos",
      JSON.stringify(normalizeAgentTodos(todos))
    );
  } catch (e) {
  }
}
function agentActiveSave(state) {
  try {
    const s = JSON.stringify(state);
    if (s.length <= 15e5)
      localStorage.setItem("ghostide-agent2-active", s);
  } catch (e) {
  }
}
function agentActiveLoad() {
  try {
    return JSON.parse(
      localStorage.getItem("ghostide-agent2-active") || "null"
    );
  } catch (e) {
    return null;
  }
}
function agentActiveClear() {
  try {
    localStorage.removeItem("ghostide-agent2-active");
  } catch (e) {
  }
}
function ckptIndexLoad() {
  try {
    const v = JSON.parse(
      localStorage.getItem("ghostide-agent2-ckpts") || "[]"
    );
    return Array.isArray(v) ? v : [];
  } catch (e) {
    return [];
  }
}
function ckptIndexSave(list) {
  try {
    localStorage.setItem(
      "ghostide-agent2-ckpts",
      JSON.stringify(list.slice(0, 40))
    );
  } catch (e) {
  }
}
function renderAgentTodos(todos, checkpoints) {
  $("todoTitle").textContent = "\u{1F916} Agent plan";
  const box = $("todoResults");
  box.innerHTML = "";
  if (!todos.length && !(checkpoints || []).length) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = "No plan items yet.";
    box.appendChild(el);
  }
  todos.forEach((t, i) => {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = (t.done ? "\u2611 " : "\u2610 ") + (i + 1) + ". " + t.text;
    box.appendChild(row);
  });
  if ((checkpoints || []).length) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = "\u26C9 " + checkpoints.length + " checkpoint(s) - restore points are in the review panel at the end of the task, and under Checkpoints after applying.";
    box.appendChild(el);
  }
  $("todoPanel").classList.remove("hidden");
}
function agentApproveRunUi(command2) {
  return new Promise((resolve) => {
    const body = addMsg(
      "SYSTEM",
      "\u{1F916} Agent wants to run:\n" + command2 + "\nApprove this command?"
    );
    agentApprovalEl = body;
    const row = document.createElement("div");
    row.className = "optRow";
    const mk = (label, val) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.onclick = () => {
        if (agentApprovalEl === body)
          agentApprovalEl = null;
        row.remove();
        resolve(val);
      };
      row.appendChild(b);
    };
    mk("\u2713 Run it", "once");
    mk("\u2713 Run, and auto-approve runs this task", "all");
    mk("\u2716 Deny", "deny");
    body.appendChild(row);
  });
}
async function agentCheckOne(path, content) {
  try {
    const d = await postJson(
      "/api/check-content",
      { path, content }
    );
    if (d.ok === true) return path + ": OK";
    if (d.ok === false) return path + ": PROBLEM " + (d.message || "") + (d.line ? " (line " + d.line + ")" : "");
    return path + ": check skipped (" + (d.note || "n/a") + ")";
  } catch (e) {
    return path + ": check failed (" + e + ")";
  }
}
async function runAgent(task, opts) {
  opts = opts || {};
  if (agentRunning) {
    addMsg("SYSTEM", "An agent task is already running.");
    return;
  }
  if (anyOpenDirty()) {
    addMsg("SYSTEM", "Agent mode works from the saved files - save your open edits first.");
    return;
  }
  agentRunning = true;
  agentStop = false;
  agentPause = false;
  agentPillShow("\u{1F916} " + task.slice(0, 60));
  const trail = [];
  const agentT0 = Date.now();
  const staged = new Map(Object.entries(opts.staged || {}));
  const deletions = new Set(opts.deletions || []);
  let todos = normalizeAgentTodos(opts.todos || []);
  let checkpoints = [];
  const runId = makeAgentRunId(
    /* @__PURE__ */ new Date(),
    Math.random().toString(36).slice(2, 6)
  );
  const runStartedAt = (/* @__PURE__ */ new Date()).toISOString();
  const runOriginals = {};
  const runSkipped = [];
  const runApprovals = [];
  const resumeOf = opts.resumeOf || null;
  if (resumeOf) {
    for (const t of resumeOf.context.trail || [])
      trail.push(t);
    for (const a of resumeOf.context.approvals || [])
      runApprovals.push(a);
  }
  let runCkptPath = "";
  async function persistRunCheckpoint() {
    if (!Object.keys(runOriginals).length && !runSkipped.length) return;
    const split = splitRunOriginals(
      runOriginals,
      [...deletions]
    );
    const payload = buildDiskCheckpoint(
      task,
      split.files,
      split.deleted
    );
    payload.runId = runId;
    payload.run = true;
    payload.skipped = runSkipped.slice();
    if (!runCkptPath) runCkptPath = runCheckpointPath(runId);
    const cd = await postJson(
      "/api/file",
      {
        path: runCkptPath,
        content: JSON.stringify(payload)
      }
    );
    if (cd.error) return;
    const idx = ckptIndexLoad();
    const entry = {
      path: runCkptPath,
      created: payload.created,
      task: payload.task,
      files: Object.keys(runOriginals),
      run: true
    };
    const at = idx.findIndex((x) => x.path === runCkptPath);
    if (at >= 0) idx[at] = entry;
    else idx.unshift(entry);
    ckptIndexSave(idx);
  }
  async function captureRunOriginal(path) {
    if (path in runOriginals || runSkipped.includes(path)) return;
    let content = null;
    try {
      const r = await fetch("/api/file?path=" + encodeURIComponent(path));
      const d = await r.json();
      if (!d.error) content = d.content;
    } catch (e) {
    }
    if (content != null && (content.length > RUN_CKPT_MAX_CHARS || content.includes("\0"))) {
      runSkipped.push(path);
    } else {
      runOriginals[path] = content;
    }
    await persistRunCheckpoint();
  }
  if (resumeOf) {
    for (const p of [...staged.keys(), ...deletions])
      await captureRunOriginal(p);
  }
  const policy = agentPolicy();
  let runAllowAll = policy === "all" || policy === "plan" && !!opts.plan;
  addMsg("YOU", "\u{1F916} " + task + (opts.plan ? "\n(following the approved plan)" : ""));
  const sendBtn = $("chatSend");
  const oldSend = sendBtn.onclick;
  sendBtn.textContent = "\u25A0 Stop agent";
  sendBtn.onclick = () => {
    agentStop = true;
  };
  const readCache = /* @__PURE__ */ new Map();
  async function readForAgent(path) {
    if (staged.has(path)) return staged.get(path);
    if (deletions.has(path)) return null;
    if (readCache.has(path)) return readCache.get(path);
    const r = await fetch("/api/file?path=" + encodeURIComponent(path));
    const d = await r.json();
    if (d.error) return null;
    readCache.set(path, d.content);
    return d.content;
  }
  async function batchPart(a) {
    if (a.type === "read") {
      const c = await readForAgent(a.path);
      return c == null ? "READ failed: " + a.path + " does not exist yet. You may create it with WRITE." : "Content of " + a.path + ":\n```\n" + c.slice(0, 8e3) + "\n```";
    }
    if (a.type === "search") {
      const d = await postJson(
        "/api/search",
        { query: a.query }
      );
      const ms = (d.matches || []).slice(0, 20);
      return "Search results for " + a.query + ":\n" + (ms.length ? ms.map((x) => x.path + ":" + x.line + " " + x.text).join("\n") : "(no matches)");
    }
    if (a.type === "semantic") {
      return semanticForAgent(a.query);
    }
    if (a.type === "list") {
      const fr = await fetch("/api/files");
      const fd = await fr.json();
      let names = (fd.files || []).filter((x) => x.type === "file").map((x) => x.path);
      if (a.path) names = names.filter((p) => p === a.path || p.startsWith(a.path + "/"));
      return "Files" + (a.path ? " under " + a.path : "") + ":\n" + names.slice(0, 120).join("\n");
    }
    if (a.type === "todo") {
      todos = addAgentTodo(todos, a.text);
      return "Plan item added: " + a.text;
    }
    if (a.type === "stepdone") {
      todos = completeAgentTodo(todos, a.text);
      return "Plan item marked done: " + a.text;
    }
    return agentToolText(a);
  }
  async function runBatch(acts) {
    const pure = acts.every((a) => a.type !== "todo" && a.type !== "stepdone");
    let parts;
    if (pure) {
      parts = await Promise.all(acts.map(batchPart));
    } else {
      parts = [];
      for (const a of acts) {
        if (agentStop) {
          parts.push("(batch stopped by the user)");
          break;
        }
        parts.push(await batchPart(a));
      }
    }
    persist();
    renderAgentTodos(todos, checkpoints);
    return parts.join("\n\n");
  }
  const EXPLORE_RULES = [
    "You are a read-only explorer for a larger agent task.",
    "Answer the question using only: READ, SEARCH, LIST,",
    "REVERSE, ECO, GIT, CONTEXT (one action per reply, or a",
    "batch of read-only actions, one per line). You cannot",
    "write, run, delete, or call MCP tools. Finish with",
    "DONE <a compact summary answering the question, with",
    "file paths and line-level facts, no speculation>."
  ].join("\n");
  async function runExplore(question) {
    const msgs = [
      { role: "system", content: BEHAVIOR.systemPrompt + "\n\n" + EXPLORE_RULES },
      { role: "user", content: "Question: " + question }
    ];
    let nudged = 0;
    for (let s = 1; s <= 6; s++) {
      if (agentStop) return "(explore stopped)";
      let reply = "";
      try {
        reply = await collectChat(msgs, 1024);
      } catch (e) {
        return "(explore failed: model call error)";
      }
      msgs.push({ role: "assistant", content: reply });
      const batch = parseAgentBatch(
        reply,
        [
          "read",
          "search",
          "list",
          "reverse",
          "eco",
          "git",
          "context"
        ]
      );
      if (batch.length > 1) {
        const out = await runBatch(batch);
        msgs.push({ role: "user", content: "Batch results:\n" + out.slice(0, 12e3) + "\nContinue or finish with DONE <summary>." });
        continue;
      }
      const a = parseAgentActionFull(reply);
      if (a.type === "done")
        return "Explore summary: " + (a.summary || "(no summary given)");
      if (a.type === "read") {
        const c = await readForAgent(a.path);
        msgs.push({ role: "user", content: c == null ? "READ failed: " + a.path + " does not exist." : "Content of " + a.path + ":\n```\n" + c.slice(0, 8e3) + "\n```" });
      } else if (a.type === "search") {
        const d = await postJson(
          "/api/search",
          { query: a.query }
        );
        const ms = (d.matches || []).slice(0, 20);
        msgs.push({ role: "user", content: "Search results for " + a.query + ":\n" + (ms.length ? ms.map((x) => x.path + ":" + x.line + " " + x.text).join("\n") : "(no matches)") });
      } else if (a.type === "list") {
        const fr = await fetch("/api/files");
        const fd = await fr.json();
        let names = (fd.files || []).filter((x) => x.type === "file").map((x) => x.path);
        if (a.path) names = names.filter((p) => p === a.path || p.startsWith(a.path + "/"));
        msgs.push({ role: "user", content: "Files:\n" + names.slice(0, 120).join("\n") });
      } else if (["reverse", "eco", "git", "context"].includes(a.type)) {
        msgs.push({
          role: "user",
          content: await agentToolText(a)
        });
      } else {
        nudged++;
        if (nudged > 1)
          return "(explore produced no summary)";
        msgs.push({ role: "user", content: "Read-only actions only, and no nested EXPLORE. Use READ, SEARCH, LIST, REVERSE, ECO, GIT or CONTEXT, then DONE <summary>." });
      }
    }
    return "(explore hit its 6-step cap without a summary)";
  }
  async function noteAppend(text) {
    const path = ".ghostide/agent-notes.md";
    let cur = "";
    try {
      const r = await fetch("/api/file?path=" + encodeURIComponent(path));
      const d2 = await r.json();
      if (!d2.error) cur = d2.content || "";
    } catch (e) {
    }
    let next = cur + "- " + text + "\n";
    if (next.length > 8e3) {
      const tail = next.slice(next.length - 7500);
      const nl = tail.indexOf("\n");
      next = "(older notes trimmed to the 8 KB cap)\n" + (nl > 0 ? tail.slice(nl + 1) : tail);
    }
    const d = await postJson(
      "/api/file",
      { path, content: next }
    );
    return !d.error;
  }
  function snapshot(label, step) {
    const cp = makeAgentCheckpoint(
      checkpoints.length + 1,
      label,
      step,
      Object.fromEntries(staged),
      [...deletions],
      todos
    );
    checkpoints.push(cp);
    persist();
    return cp;
  }
  function persist() {
    agentTodosSave(todos);
    agentActiveSave({
      task,
      plan: opts.plan || "",
      todos,
      staged: Object.fromEntries(staged),
      deletions: [...deletions],
      checkpoints: checkpoints.map((c) => ({
        n: c.n,
        label: c.label,
        step: c.step
      })),
      savedAt: Date.now()
    });
  }
  let mapText = "";
  try {
    mapText = await getRepoMap();
  } catch (e) {
  }
  let memText = "";
  try {
    const rd = await postJson(
      "/api/eco/recall",
      { task, budget: 4e3, context: true }
    );
    if (rd && rd.context) memText = rd.context;
  } catch (e) {
  }
  try {
    const es = Object.entries(emStore()).slice(-5);
    if (es.length)
      memText += "\n\nError memory (past errors and what fixed them):\n" + es.map(([sig, v]) => sig + " -> " + (v && v.fix ? v.fix : JSON.stringify(v).slice(0, 200))).join("\n");
  } catch (e) {
  }
  try {
    const nr = await fetch("/api/file?path=" + encodeURIComponent(".ghostide/agent-notes.md"));
    const nd = await nr.json();
    if (!nd.error && nd.content && nd.content.trim())
      memText += "\n\nYour agent notes from earlier runs (your own scratchpad):\n" + nd.content.slice(-1500);
  } catch (e) {
  }
  try {
    const lr = await fetch("/api/eco/replay/list");
    const ld = await lr.json();
    const last = (ld.sessions || [])[0];
    if (last)
      memText += '\n\nYour last recorded run in this workspace: "' + String(last.task || "").slice(0, 120) + '" (' + (last.saved_at || "") + ", " + (last.steps || 0) + " recorded step(s)).";
  } catch (e) {
  }
  try {
    const sd = await (await fetch("/api/mcp/servers")).json();
    const servers = sd && sd.servers || [];
    if (servers.length) {
      const lines = [];
      for (const s of servers.slice(0, 3)) {
        try {
          const td = await postJson(
            "/api/mcp/tools",
            { server: s.name }
          );
          for (const t of (td.tools || []).filter((x) => x.enabled !== false).slice(0, 10))
            lines.push("- MCP " + s.name + " " + t.name + (t.description ? " - " + String(t.description).slice(0, 100) : ""));
        } catch (e) {
        }
      }
      if (lines.length)
        memText += "\n\nMCP tools available in this workspace (call with the MCP action):\n" + lines.join("\n");
    }
  } catch (e) {
  }
  try {
    const wd = await (await fetch("/api/git/worktrees")).json();
    const wts = wd && wd.worktrees || [];
    if (wts.length > 1)
      memText += "\n\nGit worktrees in this workspace: " + wts.map((w) => (w.path || "").split("/").pop() + " (" + (w.branch || "detached") + ")").join(", ") + ".";
  } catch (e) {
  }
  try {
    const bd = await postJson("/api/eco/board", {});
    const line = boardSummaryLine(bd);
    if (line) memText += "\n\nStudio board: " + line + ".";
  } catch (e) {
  }
  try {
    const gs = await (await fetch("/api/git/status")).json();
    if (gs && gs.branch)
      memText += "\n\nGit: on branch " + gs.branch + ", " + (gs.changes || []).length + " changed file(s) not yet committed." + /* Cycle 4 I16: upstream distance joins the
         priming (the fields landed with I1). */
      (gs.ahead ? " " + gs.ahead + " commit(s) ahead of upstream." : "") + (gs.behind ? " " + gs.behind + " commit(s) behind upstream." : "") + /* Cycle 7 I19: stashed work is part of the
         lay of the land too. */
      (gs.stash ? " " + gs.stash + " stash entries shelved." : "") + /* Cycle 5 I20: name the first few changed
         paths, not just the count. */
      ((gs.changes || []).length ? " Changed: " + gs.changes.slice(0, 3).map((c) => c.path).join(", ") + (gs.changes.length > 3 ? " (+" + (gs.changes.length - 3) + " more)" : "") + "." : "");
  } catch (e) {
  }
  try {
    const fl = await (await fetch("/api/files")).json();
    const paths = (fl.files || []).filter((f) => f.type === "file").map((f) => f.path);
    const tests = paths.filter((p) => /(^|\/)(tests?|__tests__)\//.test(p) || /(^|\/)test_[^/]*\.py$/.test(p) || /(_test|\.test|\.spec)\.[a-z]+$/.test(p));
    if (tests.length)
      memText += "\n\nTests: " + tests.length + " test file(s) in this workspace (e.g. " + tests[0] + "). Keep them passing.";
    else
      memText += "\n\nTests: no test files found in this workspace.";
    const dirs = new Set(paths.filter((p) => p.includes("/")).map((p) => p.split("/").slice(0, -1).join("/")));
    let bigName = "", bigSize = 0;
    for (const f of fl.files || []) {
      if (f.type === "file" && (f.size || 0) > bigSize) {
        bigSize = f.size || 0;
        bigName = f.path;
      }
    }
    memText += "\n\nWorkspace shape: " + paths.length + " file(s) across " + dirs.size + " folder(s)" + (bigName ? "; largest is " + bigName + " (" + (bigSize >= 1024 ? Math.round(bigSize / 1024) + " KB" : "under 1 KB") + ")." : ".");
  } catch (e) {
  }
  if (memText)
    addMsg("SYSTEM", "\u{1F4DA} Agent primed with project memory (GhostRecall + error memory).");
  const stepCap = resumeOf ? resumeOf.rec.budget.stepCap : agentStepCap();
  const stepOffset = resumeOf ? resumeOf.rec.steps.count | 0 : 0;
  const messages = [
    { role: "system", content: BEHAVIOR.systemPrompt + "\n\n" + AGENT_RULES + (mapText ? "\n\n" + mapText : "") + (memText ? "\n\nProject memory for this task:\n" + memText.slice(0, 8e3) : "") + (opts.plan ? "\n\nApproved plan:\n" + opts.plan : "") + /* Cycle 6 I6: state the run's real budget when
       it moves off the built-in default. Mobile
       Cycle 2, M6: on the phone that is the normal
       case (25, not 50), so the model is told. */
    (stepCap !== AGENT_MAX_STEPS ? "\n\nYour step budget for this run is " + stepCap + " actions." : "") },
    { role: "user", content: "Task: " + task + (currentFile ? "\nThe user is currently editing: " + currentFile : "") + (todos.length ? "\nPlan items: " + todos.map((t, i) => i + 1 + ". " + t.text).join(" | ") : "") }
  ];
  if (resumeOf) {
    messages[0].content += "\n\n" + buildResumeBriefing(
      resumeOf.rec,
      resumeOf.context
    );
    messages[1].content += "\n\nThis continues the interrupted run of this task (see the continuation briefing). " + resumeBudget(resumeOf.rec).remaining + " step(s) remain in the task budget.";
  }
  snapshot("task start", 0);
  let outcome = "cap";
  let summary = "";
  let nudges = 0;
  let repairs = 0;
  let lastSig = "";
  let sigCount = 0;
  let lastBad = [];
  const repairCap = Math.max(0, Math.min(
    5,
    Number(settings.agentRepairRounds ?? 3) || 0
  ));
  async function doneGate() {
    if (!staged.size || repairs >= repairCap) return true;
    const notes = [];
    for (const [p, c] of staged)
      notes.push(await agentCheckOne(p, c));
    const bad = notes.filter((n) => n.includes("PROBLEM"));
    lastBad = bad;
    if (!bad.length) return true;
    repairs++;
    addMsg("SYSTEM", "\u{1F6E0} DONE held: " + bad.length + " staged check(s) failing (repair round " + repairs + "/" + repairCap + ")");
    messages.push({ role: "user", content: "DONE refused: your staged changes fail their automatic checks:\n" + bad.join("\n") + "\nFix them with WRITE or EDIT, then finish with DONE again." });
    return false;
  }
  let sup = null;
  if (phoneGuardOnAndroid()) {
    sup = {
      rec: null,
      chain: Promise.resolve(),
      granted: true
    };
    try {
      sup.granted = !window.GhostNative || !window.GhostNative.notificationsGranted || !!window.GhostNative.notificationsGranted();
    } catch (e) {
      sup.granted = true;
    }
    if (resumeOf) {
      sup.rec = supSetStatus(
        resumeOf.rec,
        "interrupted",
        resumeOf.rec.updatedAt
      );
      sup.rec = supSetStatus(
        sup.rec,
        "running",
        (/* @__PURE__ */ new Date()).toISOString()
      );
      sup.rec.payload.segments = (sup.rec.payload.segments | 0) + 1;
      sup.rec.payload.runId = runId;
      sup.chain = sup.chain.then(() => taskRecordUpdate(sup.rec));
    } else {
      sup.rec = supNewRecord({
        id: makeTaskId(
          /* @__PURE__ */ new Date(),
          Math.random().toString(36).slice(2, 8)
        ),
        task,
        stepCap,
        workspace: historyScope || "on-device",
        platform: "android",
        planPath: opts.planPath || null,
        runId,
        at: (/* @__PURE__ */ new Date()).toISOString()
      });
      sup.chain = sup.chain.then(() => taskRecordCreate(sup.rec));
    }
    supSetLiveTask(sup.rec.id);
    try {
      if (window.GhostNative && window.GhostNative.runStarted)
        window.GhostNative.runStarted(sup.rec.title);
    } catch (e) {
    }
    addMsg("SYSTEM", "\u{1F6E1} Supervised run: progress is saved to the task record as it goes. If Android closes the app, the run stops safely and can be resumed from the last saved step in the Tasks panel.");
    if (!sup.granted)
      addMsg("SYSTEM", "Note: notifications are off for GhostIDE, so if an approval is needed while you are in another app, the run will wait without notifying you.");
  }
  let pairRec = null;
  if (!sup) {
    pairRec = {
      rec: null,
      chain: Promise.resolve(),
      seen: 0,
      init: null
    };
    pairRec.init = (async () => {
      try {
        const r = await _rawFetch(
          "/api/supervision/status"
        );
        if (!r.ok) {
          pairRec = null;
          return;
        }
        const st = await r.json();
        if (!st || !st.enabled || st.paired) {
          pairRec = null;
          return;
        }
        pairRec.rec = supNewRecord({
          id: makeTaskId(
            /* @__PURE__ */ new Date(),
            Math.random().toString(36).slice(2, 8)
          ),
          task,
          stepCap,
          workspace: historyScope || "desktop",
          platform: "desktop",
          planPath: opts.planPath || null,
          runId,
          at: (/* @__PURE__ */ new Date()).toISOString()
        });
        pairRec.chain = pairRec.chain.then(() => taskRecordCreate(pairRec.rec));
        addMsg("SYSTEM", "\u{1F4F1} Phone pairing is on: this run's progress is saved to its task record as it goes, and a paired phone can watch it and leave follow-ups.");
      } catch (e) {
        pairRec = null;
      }
    })();
  }
  function pairSync(status) {
    if (!pairRec || !pairRec.rec)
      return Promise.resolve();
    pairRec.chain = pairRec.chain.then(async () => {
      try {
        const got = await getJson("/api/tasks?id=" + encodeURIComponent(pairRec.rec.id));
        const srv = got && got.record;
        if (srv && srv.payload && Array.isArray(srv.payload.followups)) {
          const fus = srv.payload.followups;
          if (fus.length > pairRec.seen) {
            for (const fu of fus.slice(pairRec.seen)) {
              messages.push({
                role: "user",
                content: "Note from your paired phone (" + (fu.from || "phone") + ", " + (fu.at || "") + "): " + (fu.text || "")
              });
              addMsg("SYSTEM", "\u{1F4F1} Follow-up from your phone: " + (fu.text || ""));
            }
            pairRec.seen = fus.length;
          }
          pairRec.rec.payload.followups = fus;
        }
        const lastT = trail.length ? trail[trail.length - 1] : null;
        let rec = supApplyStep(pairRec.rec, {
          count: trail.filter((t) => t.step > 0).length,
          lastLabel: lastT ? (String(lastT.type || "") + " " + String(lastT.target || "")).trim() : "",
          approvals: taskApprovalsSummary(
            runApprovals
          ),
          checkpoint: runCkptPath || null,
          at: (/* @__PURE__ */ new Date()).toISOString()
        });
        if (status)
          rec = supSetStatus(
            rec,
            status,
            (/* @__PURE__ */ new Date()).toISOString()
          );
        pairRec.rec = rec;
        await taskRecordUpdate(rec);
      } catch (e) {
      }
    });
    return pairRec.chain;
  }
  function supSync(status) {
    if (!sup) return;
    sup.chain = sup.chain.then(async () => {
      try {
        const lastT = trail.length ? trail[trail.length - 1] : null;
        let rec = supApplyStep(sup.rec, {
          count: trail.filter((t) => t.step > 0).length,
          lastLabel: lastT ? (String(lastT.type || "") + " " + String(lastT.target || "")).trim() : "",
          approvals: taskApprovalsSummary(runApprovals),
          checkpoint: runCkptPath || null,
          at: (/* @__PURE__ */ new Date()).toISOString()
        });
        if (status)
          rec = supSetStatus(
            rec,
            status,
            (/* @__PURE__ */ new Date()).toISOString()
          );
        sup.rec = rec;
        await taskRecordUpdate(rec);
        const ctx = fitRunContext(buildRunContext({
          taskId: rec.id,
          runId,
          task,
          plan: opts.plan || "",
          todos,
          staged: Object.fromEntries(staged),
          deletions: [...deletions],
          trail,
          approvals: runApprovals,
          stepCount: rec.steps.count,
          at: (/* @__PURE__ */ new Date()).toISOString()
        }));
        if (ctx)
          await supWriteContext(
            rec.payload.contextPath,
            ctx
          );
        else
          await supWriteContext(
            rec.payload.contextPath,
            {
              kind: RUN_CONTEXT_KIND,
              version: RUN_CONTEXT_VERSION,
              taskId: rec.id,
              tooLarge: true,
              savedAt: (/* @__PURE__ */ new Date()).toISOString()
            }
          );
      } catch (e) {
      }
    });
  }
  async function supApprovalBegin() {
    if (!sup) return;
    supSync("waiting-approval");
    await sup.chain;
    try {
      const decision = approvalNotifyDecision({
        waiting: true,
        pageHidden: document.hidden,
        granted: sup.granted
      });
      if (decision === "notify" && window.GhostNative && window.GhostNative.approvalNeeded)
        window.GhostNative.approvalNeeded(sup.rec.title);
    } catch (e) {
    }
  }
  function supApprovalEnd() {
    if (!sup) return;
    supSync("running");
  }
  for (let step = stepOffset + 1; step <= stepCap; step++) {
    if (sup) supSync();
    if (pairRec) await pairSync();
    if (thermalWatchdog() === "stop") {
      addMsg("SYSTEM", "\u{1F321} Agent stopped: the device reached severe heat. (Thermal guard.)");
      agentStop = true;
    }
    while (agentPause && !agentStop) {
      agentPillStep("\u23F8 Agent paused at step " + step + " - tap \u25B6 to resume");
      await new Promise((r) => setTimeout(r, 400));
    }
    if (agentStop) {
      outcome = "stopped";
      break;
    }
    agentPillStep("\u{1F916} step " + step + "/" + stepCap + " \xB7 " + task.slice(0, 40));
    addMsg("SYSTEM", "\u{1F916} step " + step + "/" + stepCap);
    if (step > 1 && step % 10 === 1)
      addMsg("SYSTEM", "\u{1F4CA} " + (step - 1) + " steps in, " + Math.round((Date.now() - agentT0) / 1e3) + "s elapsed, " + staged.size + " file(s) staged, " + repairs + " repair round(s) used.");
    let reply = "";
    try {
      const compacted = compactAgentMessages(
        messages,
        agentStateSummary(
          Object.fromEntries(staged),
          [...deletions],
          todos,
          lastBad
        )
      );
      reply = await collectChat(compacted, 2048);
    } catch (e) {
      addMsg("SYSTEM", "Agent: model call failed: " + e);
      outcome = "failed";
      break;
    }
    messages.push({ role: "assistant", content: reply });
    const batch = parseAgentBatch(reply);
    if (batch.length > 1) {
      addMsg("SYSTEM", "\u{1F9FA} Batch of " + batch.length + " actions: " + batch.map((a) => a.type.toUpperCase()).join(", "));
      for (const a of batch)
        trail.push({
          step,
          type: a.type,
          target: a.path || a.query || a.tool || ""
        });
      const out = await runBatch(batch);
      messages.push({ role: "user", content: "Batch results:\n" + out.slice(0, 16e3) + "\nContinue with the next action (or a batch of read-only actions)." });
      continue;
    }
    const act = parseAgentActionFull(reply);
    trail.push({
      step,
      type: act.type,
      target: act.path || act.command || act.query || act.server || act.question || (act.text ? act.text.slice(0, 60) : "") || ""
    });
    const sig = act.type + "|" + (act.path || "") + "|" + (act.command || "") + "|" + (act.query || "");
    if (sig === lastSig) sigCount++;
    else {
      lastSig = sig;
      sigCount = 1;
    }
    if (sigCount >= 4) {
      addMsg("SYSTEM", "\u{1F501} Agent stopped: the same action repeated " + sigCount + " times in a row (" + act.type + "). Nothing was written.");
      outcome = "looping";
      break;
    }
    if (act.type === "read") {
      const content = await readForAgent(act.path);
      addMsg("SYSTEM", "\u{1F4D6} READ " + act.path);
      messages.push({ role: "user", content: content == null ? "READ failed: " + act.path + " does not exist yet. You may create it with WRITE." : "Content of " + act.path + ":\n```\n" + content.slice(0, 12e3) + "\n```" });
    } else if (act.type === "search") {
      const d = await postJson("/api/search", { query: act.query });
      const ms = (d.matches || []).slice(0, 20);
      addMsg("SYSTEM", "\u{1F50E} SEARCH " + act.query + " - " + ms.length + " match(es)");
      messages.push({ role: "user", content: "Search results for " + act.query + ":\n" + (ms.length ? ms.map((x) => x.path + ":" + x.line + " " + x.text).join("\n") : "(no matches)") });
    } else if (act.type === "semantic") {
      addMsg("SYSTEM", "\u2726 SEMANTIC " + act.query);
      messages.push({
        role: "user",
        content: await semanticForAgent(act.query)
      });
    } else if (act.type === "list") {
      const fr = await fetch("/api/files");
      const fd = await fr.json();
      let names = (fd.files || []).filter((x) => x.type === "file").map((x) => x.path);
      if (act.path) names = names.filter((p) => p === act.path || p.startsWith(act.path + "/"));
      addMsg("SYSTEM", "\u{1F5C2} LIST " + (act.path || "(all)") + " - " + names.length + " file(s)");
      messages.push({ role: "user", content: "Files" + (act.path ? " under " + act.path : "") + ":\n" + names.slice(0, 120).join("\n") });
    } else if (act.type === "write") {
      await captureRunOriginal(act.path);
      staged.set(act.path, act.content);
      deletions.delete(act.path);
      const note = await agentCheckOne(act.path, act.content);
      snapshot("WRITE " + act.path, step);
      addMsg("SYSTEM", "\u270F\uFE0F WRITE " + act.path + " (staged - not saved)\n" + note);
      messages.push({ role: "user", content: "Staged " + act.path + ". " + staged.size + " file(s) staged. Automatic check: " + note + " Continue." });
    } else if (act.type === "edit") {
      await captureRunOriginal(act.path);
      const base = await readForAgent(act.path);
      const r = applyEditPatch(base, act.oldText, act.newText);
      if (!r.ok) {
        addMsg("SYSTEM", "\u270F\uFE0F EDIT " + act.path + " failed: " + r.error);
        messages.push({ role: "user", content: "EDIT failed for " + act.path + ": " + r.error });
      } else {
        staged.set(act.path, r.content);
        deletions.delete(act.path);
        const note = await agentCheckOne(act.path, r.content);
        snapshot("EDIT " + act.path, step);
        addMsg("SYSTEM", "\u270F\uFE0F EDIT " + act.path + " (staged - not saved)\n" + note);
        messages.push({ role: "user", content: "Edit staged for " + act.path + ". Automatic check: " + note + " Continue." });
      }
    } else if (act.type === "editbad") {
      messages.push({ role: "user", content: "That EDIT for " + act.path + " had no usable patch. Send EDIT with two fenced blocks (exact old text, then replacement), or one block using <<<<<<< SEARCH / ======= / >>>>>>> REPLACE markers." });
    } else if (act.type === "run") {
      if (policy === "queue") {
        const q = await postJson(
          "/api/approve/enqueue",
          {
            kind: "run",
            command: act.command,
            summary: "Agent task: " + task.slice(0, 200)
          }
        );
        if (q.error) {
          messages.push({ role: "user", content: "Queueing that command failed: " + q.error + " Continue without it." });
        } else {
          runApprovals.push({
            kind: "run",
            target: act.command,
            verdict: "queued"
          });
          addMsg("SYSTEM", "\u{1F4E5} RUN queued for approval (" + q.id + "): " + act.command);
          messages.push({ role: "user", content: "That command went to the Approve queue (" + q.id + ") and has NOT run. The user decides in Tools > Approve queue. Continue without its output, or finish with DONE." });
        }
        continue;
      }
      const wasAuto = runAllowAll;
      let verdict = "all";
      if (!runAllowAll) {
        if (sup) await supApprovalBegin();
        if (pairRec) await pairSync("waiting-approval");
        verdict = await agentApproveRunUi(act.command);
        if (sup) supApprovalEnd();
        if (pairRec) pairSync("running");
      }
      if (verdict === "all") runAllowAll = true;
      if (agentStop) {
        outcome = "stopped";
        break;
      }
      runApprovals.push({
        kind: "run",
        target: act.command,
        verdict: verdict === "deny" ? "denied" : wasAuto ? "auto" : verdict === "all" ? "granted-all" : "granted"
      });
      if (verdict === "deny") {
        addMsg("SYSTEM", "\u26D4 RUN denied by you: " + act.command);
        messages.push({ role: "user", content: "The user denied that command. Do not retry it; find another way or finish with DONE." });
      } else {
        const d = await postJson(
          "/api/terminal",
          { command: act.command }
        );
        const out = ((d.stdout || "") + (d.stderr || "")).slice(-6e3);
        addMsg("SYSTEM", "\u25B6 RUN " + act.command + " - exit " + (d.code != null ? d.code : "?") + "\n" + out.slice(-1200));
        messages.push({ role: "user", content: "Command ran: " + act.command + "\nExit code: " + d.code + "\nOutput (tail):\n" + (out || "(no output)") });
      }
    } else if (act.type === "delete") {
      if (policy === "queue") {
        const q = await postJson(
          "/api/approve/enqueue",
          {
            kind: "delete",
            path: act.path,
            summary: "Agent task: " + task.slice(0, 200)
          }
        );
        if (q.error) {
          messages.push({ role: "user", content: "Queueing that deletion failed: " + q.error + " Continue without it." });
        } else {
          runApprovals.push({
            kind: "delete",
            target: act.path,
            verdict: "queued"
          });
          addMsg("SYSTEM", "\u{1F4E5} DELETE queued for approval (" + q.id + "): " + act.path);
          messages.push({ role: "user", content: "Deletion of " + act.path + " went to the Approve queue (" + q.id + ") and has NOT happened. The user decides in Tools > Approve queue. Continue." });
        }
        continue;
      }
      await captureRunOriginal(act.path);
      staged.delete(act.path);
      deletions.add(act.path);
      snapshot("DELETE " + act.path, step);
      addMsg("SYSTEM", "\u{1F5D1} DELETE " + act.path + " (staged - not deleted yet)");
      messages.push({ role: "user", content: "Deletion of " + act.path + " staged. It happens only if the user approves it in review. Continue." });
    } else if (act.type === "todo") {
      todos = addAgentTodo(todos, act.text);
      persist();
      renderAgentTodos(todos, checkpoints);
      messages.push({ role: "user", content: "Plan item added. Items now: " + todos.map((t, i) => i + 1 + ". " + t.text).join(" | ") });
    } else if (act.type === "stepdone") {
      todos = completeAgentTodo(todos, act.text);
      persist();
      renderAgentTodos(todos, checkpoints);
      messages.push({
        role: "user",
        content: "Plan item marked done. Continue."
      });
    } else if (act.type === "check") {
      const notes = [];
      for (const [p, c] of staged)
        notes.push(await agentCheckOne(p, c));
      lastBad = notes.filter((n) => n.includes("PROBLEM"));
      if (!notes.length) notes.push("nothing staged to check");
      addMsg("SYSTEM", "\u{1F50D} CHECK\n" + notes.join("\n"));
      messages.push({ role: "user", content: "Check results:\n" + notes.join("\n") + "\nFix any problems with another WRITE or EDIT, or finish with DONE." });
    } else if (act.type === "mcp") {
      if (act.argsError) {
        messages.push({
          role: "user",
          content: await agentToolText(act)
        });
      } else if (act._d8why = await mcpRunRefusal(act)) {
        const why = act._d8why;
        runApprovals.push({
          kind: "mcp",
          target: act.server + "." + act.tool,
          verdict: "disabled"
        });
        addMsg("SYSTEM", "\u26D4 MCP call refused: " + act.server + "." + act.tool + " - " + why);
        messages.push({ role: "user", content: "That MCP call was refused: " + why + " Do not retry it; find another way or finish with DONE." });
      } else if (policy !== "queue" && await mcpRunAllowed(act)) {
        runApprovals.push({
          kind: "mcp",
          target: act.server + "." + act.tool,
          verdict: "allowed"
        });
        const t = await agentToolText(act);
        messages.push({
          role: "user",
          content: t + "\nContinue."
        });
      } else if (policy === "queue") {
        const q = await postJson(
          "/api/approve/enqueue",
          {
            kind: "mcp",
            mcp: {
              server: act.server,
              tool: act.tool,
              arguments: act.args || {}
            },
            summary: "Agent task: " + task.slice(0, 200)
          }
        );
        if (q.error) {
          messages.push({ role: "user", content: "Queueing that MCP call failed: " + q.error + " Continue without it." });
        } else {
          runApprovals.push({
            kind: "mcp",
            target: act.server + "." + act.tool,
            verdict: "queued"
          });
          addMsg("SYSTEM", "\u{1F4E5} MCP call queued for approval (" + q.id + "): " + act.server + "." + act.tool);
          messages.push({ role: "user", content: "That MCP call went to the Approve queue (" + q.id + ") and has NOT run. The user decides in Tools > Approve queue. Continue without its result, or finish with DONE." });
        }
      } else if (!runAllowAll) {
        if (sup) await supApprovalBegin();
        if (pairRec) await pairSync("waiting-approval");
        const verdict = await agentApproveRunUi("MCP " + act.server + "." + act.tool + " " + JSON.stringify(act.args || {}).slice(0, 300));
        if (sup) supApprovalEnd();
        if (pairRec) pairSync("running");
        if (verdict === "all") runAllowAll = true;
        if (agentStop) {
          outcome = "stopped";
          break;
        }
        runApprovals.push({
          kind: "mcp",
          target: act.server + "." + act.tool,
          verdict: verdict === "deny" ? "denied" : verdict === "all" ? "granted-all" : "granted"
        });
        if (verdict === "deny") {
          addMsg("SYSTEM", "\u26D4 MCP call denied by you: " + act.server + "." + act.tool);
          messages.push({ role: "user", content: "The user denied that MCP call. Do not retry it; find another way or finish with DONE." });
        } else {
          const t = await agentToolText(act);
          messages.push({
            role: "user",
            content: t + "\nContinue."
          });
        }
      } else {
        runApprovals.push({
          kind: "mcp",
          target: act.server + "." + act.tool,
          verdict: "auto"
        });
        const t = await agentToolText(act);
        messages.push({
          role: "user",
          content: t + "\nContinue."
        });
      }
    } else if (act.type === "explore") {
      addMsg("SYSTEM", "\u{1F9ED} EXPLORE " + act.question);
      const t = await runExplore(act.question);
      addMsg("SYSTEM", "\u{1F9ED} " + t.slice(0, 300));
      messages.push({ role: "user", content: t + "\nContinue the main task." });
    } else if (act.type === "note") {
      const ok = await noteAppend(act.text);
      addMsg("SYSTEM", "\u{1F5D2} NOTE " + (ok ? "saved to your scratchpad" : "FAILED to save"));
      messages.push({ role: "user", content: ok ? "Note saved. It will be in your briefing on future runs in this workspace. Continue." : "Saving the note failed. Continue without it." });
    } else if ([
      "reverse",
      "eco",
      "git",
      "verify",
      "test"
    ].includes(act.type)) {
      addMsg("SYSTEM", "\u{1F9F0} " + act.type.toUpperCase() + (act.path ? " " + act.path : "") + (act.tool ? " " + act.tool : "") + (act.what ? " " + act.what : ""));
      const t = await agentToolText(act);
      messages.push({ role: "user", content: t + "\nContinue." });
    } else if (act.type === "done") {
      if (await doneGate()) {
        outcome = "done";
        summary = act.summary;
        break;
      }
    } else if (act.type === "ask") {
      addMsg("GHOST", "\u2753 " + act.question);
      outcome = "asked";
      break;
    } else {
      nudges++;
      if (nudges > 1) {
        addMsg("SYSTEM", "Agent stopped: two replies in a row had no action in them.");
        outcome = "failed";
        break;
      }
      messages.push({ role: "user", content: "That reply had no action. Reply with exactly one action: READ, SEARCH, LIST, WRITE, EDIT, RUN, DELETE, TODO, STEP_DONE, CHECK, REVERSE, ECO, VERIFY, TEST, GIT, MCP, EXPLORE, NOTE, DONE, or ASK - or a batch of read-only actions, one per line." });
    }
    if (sigCount === 3)
      messages.push({ role: "user", content: "Warning: you have repeated the same action 3 times. If it is not producing new information, change approach or finish with DONE." });
  }
  if (repairs)
    trail.push({
      step: 0,
      type: "repairs",
      target: repairs + " repair round(s)"
    });
  saveTrail(task, trail, (Date.now() - agentT0) / 1e3);
  const runFilesChanged = [];
  for (const p of staged.keys())
    runFilesChanged.push({
      path: p,
      kind: runChangeKind(p, runOriginals, [...deletions])
    });
  for (const p of deletions)
    if (!staged.has(p))
      runFilesChanged.push({ path: p, kind: "deleted" });
  if (sup) {
    await sup.chain;
    sup.rec = supSetStatus(
      sup.rec,
      taskStatusFromOutcome(outcome),
      (/* @__PURE__ */ new Date()).toISOString()
    );
  }
  if (pairRec) {
    await pairRec.init;
    if (pairRec) {
      await pairSync();
      await pairRec.chain;
      if (pairRec.rec)
        pairRec.rec = supSetStatus(
          pairRec.rec,
          taskStatusFromOutcome(outcome),
          (/* @__PURE__ */ new Date()).toISOString()
        );
    }
  }
  const liveRec = sup ? sup.rec : pairRec && pairRec.rec || null;
  postRunRecord({
    id: runId,
    mode: "act",
    task,
    planPath: opts.planPath || null,
    startedAt: runStartedAt,
    endedAt: (/* @__PURE__ */ new Date()).toISOString(),
    outcome,
    summary: summary || "",
    steps: trail.filter((t) => t.step > 0),
    approvals: runApprovals,
    filesChanged: runFilesChanged,
    checkpoint: runCkptPath || null,
    skipped: runSkipped,
    /* M2: a supervised run finishes the record it
       started, under its own id, createdAt and cap,
       with the arc complete and the context closed.
       M10: a pairing-supervised desktop run finishes
       its live record the same way, follow-ups
       included. */
    taskId: liveRec ? liveRec.id : void 0,
    taskCreatedAt: liveRec ? liveRec.createdAt : void 0,
    taskStepCap: liveRec ? stepCap : void 0,
    taskPayloadExtra: liveRec ? Object.assign(
      {
        segments: liveRec.payload.segments,
        arc: liveRec.payload.arc,
        contextPath: null
      },
      liveRec.payload.followups && liveRec.payload.followups.length ? { followups: liveRec.payload.followups } : {}
    ) : void 0
  });
  if (sup) {
    const doneContextPath = sup.rec.payload.contextPath;
    sup.chain = sup.chain.then(async () => {
      await supDeleteContext(doneContextPath);
      try {
        if (window.GhostNative && window.GhostNative.runEnded)
          window.GhostNative.runEnded();
      } catch (e) {
      }
      supSetLiveTask(null);
    });
  }
  sendBtn.textContent = "Send";
  sendBtn.onclick = oldSend;
  agentRunning = false;
  if (outcome === "done") {
    try {
      const hd = await postJson("/api/eco/handoff", {});
      if (hd && !hd.error)
        addMsg("SYSTEM", "\u{1F4E6} Session handoff saved at .ghostide/handoff/HANDOFF.md (GhostHandoff).");
    } catch (e) {
    }
  }
  if (outcome === "stopped") {
    addMsg("SYSTEM", "Agent stopped by you. Nothing was written - the staged changes stay saved as a resumable task (Chat options: Resume agent task).");
    persist();
  } else if (outcome === "cap") {
    addMsg("SYSTEM", "Agent hit the " + stepCap + "-step cap.");
  }
  if ((outcome === "done" || outcome === "cap") && (staged.size || deletions.size)) {
    agentActiveClear();
    addMsg("GHOST", "\u{1F916} " + (summary || "Task run complete") + " - review the " + staged.size + " file change(s)" + (deletions.size ? " and " + deletions.size + " deletion(s)" : "") + " below. Nothing is saved until you approve. (Run: " + trail.filter((t) => t.step > 0).length + " step(s), " + repairs + " repair round(s), " + Math.round((Date.now() - agentT0) / 1e3) + "s.)");
    openAgentReview({
      staged,
      deletions,
      checkpoints,
      todos,
      task,
      runId,
      runCkptPath: runCkptPath || "",
      runOriginals,
      runSkipped
    });
  } else if (outcome === "done") {
    agentActiveClear();
    addMsg("GHOST", "\u{1F916} Done: " + summary + " (Run: " + trail.filter((t) => t.step > 0).length + " step(s), " + repairs + " repair round(s), " + Math.round((Date.now() - agentT0) / 1e3) + "s.)");
  }
  agentPillHide();
  notifyRunDone(
    "agent",
    task,
    outcome === "done" || outcome === "asked",
    agentT0
  );
  if (agentQueue.length) {
    const nextTask = agentQueue.shift();
    addMsg("SYSTEM", "\u25B6 Starting queued task (" + agentQueue.length + " left): " + nextTask.slice(0, 80));
    setTimeout(() => runAgent(nextTask), 50);
  }
}
async function runPlan(task) {
  if (agentRunning) {
    addMsg("SYSTEM", "An agent task is already running.");
    return;
  }
  agentRunning = true;
  agentStop = false;
  agentPause = false;
  agentPillShow("\u{1F4DD} Planning: " + task.slice(0, 50));
  const trail = [];
  const planT0 = Date.now();
  const planRunId = makeAgentRunId(
    /* @__PURE__ */ new Date(),
    Math.random().toString(36).slice(2, 6)
  );
  const planStartedAt = (/* @__PURE__ */ new Date()).toISOString();
  let planPath = "";
  let todos = [];
  addMsg("YOU", "\u{1F4DD} Plan: " + task);
  const sendBtn = $("chatSend");
  const oldSend = sendBtn.onclick;
  sendBtn.textContent = "\u25A0 Stop planning";
  sendBtn.onclick = () => {
    agentStop = true;
  };
  let mapText = "";
  try {
    mapText = await getRepoMap();
  } catch (e) {
  }
  const messages = [
    { role: "system", content: BEHAVIOR.systemPrompt + "\n\n" + AGENT_PLAN_RULES + (mapText ? "\n\n" + mapText : "") },
    { role: "user", content: "Task: " + task + (currentFile ? "\nThe user is currently editing: " + currentFile : "") }
  ];
  const readCache = /* @__PURE__ */ new Map();
  let planText = "";
  let summary = "";
  let outcome = "cap";
  let nudges = 0;
  for (let step = 1; step <= AGENT_PLAN_MAX_STEPS; step++) {
    while (agentPause && !agentStop) {
      agentPillStep("\u23F8 Planning paused at step " + step + " - tap \u25B6 to resume");
      await new Promise((r) => setTimeout(r, 400));
    }
    if (agentStop) {
      outcome = "stopped";
      break;
    }
    agentPillStep("\u{1F4DD} planning step " + step + "/" + AGENT_PLAN_MAX_STEPS + " \xB7 " + task.slice(0, 40));
    addMsg("SYSTEM", "\u{1F4DD} planning step " + step + "/" + AGENT_PLAN_MAX_STEPS);
    let reply = "";
    try {
      reply = await collectChat(messages, 2048);
    } catch (e) {
      addMsg("SYSTEM", "Plan: model call failed: " + e);
      outcome = "failed";
      break;
    }
    messages.push({ role: "assistant", content: reply });
    const pBatch = parseAgentBatch(
      reply,
      [
        "read",
        "search",
        "semantic",
        "list",
        "todo",
        "reverse",
        "eco",
        "git"
      ]
    );
    if (pBatch.length > 1) {
      const parts = [];
      for (const a of pBatch) {
        if (a.type === "read") {
          let c = readCache.get(a.path);
          if (c === void 0) {
            const r = await fetch("/api/file?path=" + encodeURIComponent(a.path));
            const d = await r.json();
            c = d.error ? null : d.content;
            readCache.set(a.path, c);
          }
          parts.push(c == null ? "READ failed: " + a.path + " does not exist." : "Content of " + a.path + ":\n```\n" + c.slice(0, 8e3) + "\n```");
        } else if (a.type === "search") {
          const d = await postJson(
            "/api/search",
            { query: a.query }
          );
          const ms = (d.matches || []).slice(0, 20);
          parts.push("Search results for " + a.query + ":\n" + (ms.length ? ms.map((x) => x.path + ":" + x.line + " " + x.text).join("\n") : "(no matches)"));
        } else if (a.type === "semantic") {
          parts.push(await semanticForAgent(a.query));
        } else if (a.type === "list") {
          const fr = await fetch("/api/files");
          const fd = await fr.json();
          let names = (fd.files || []).filter((x) => x.type === "file").map((x) => x.path);
          if (a.path) names = names.filter((p) => p === a.path || p.startsWith(a.path + "/"));
          parts.push("Files:\n" + names.slice(0, 120).join("\n"));
        } else if (a.type === "todo") {
          todos = addAgentTodo(todos, a.text);
          parts.push("Plan step recorded: " + a.text);
        } else {
          parts.push(await agentToolText(a));
        }
      }
      agentTodosSave(todos);
      renderAgentTodos(todos, []);
      messages.push({ role: "user", content: "Batch results:\n" + parts.join("\n\n").slice(0, 16e3) + "\nContinue." });
      continue;
    }
    const act = parseAgentActionFull(reply);
    trail.push({
      step,
      type: act.type,
      target: act.path || act.command || act.query || act.server || ""
    });
    if (act.type === "read") {
      let content = readCache.get(act.path);
      if (content === void 0) {
        const r = await fetch("/api/file?path=" + encodeURIComponent(act.path));
        const d = await r.json();
        content = d.error ? null : d.content;
        readCache.set(act.path, content);
      }
      addMsg("SYSTEM", "\u{1F4D6} READ " + act.path);
      messages.push({ role: "user", content: content == null ? "READ failed: " + act.path + " does not exist." : "Content of " + act.path + ":\n```\n" + content.slice(0, 12e3) + "\n```" });
    } else if (act.type === "search") {
      const d = await postJson("/api/search", { query: act.query });
      const ms = (d.matches || []).slice(0, 20);
      messages.push({ role: "user", content: "Search results for " + act.query + ":\n" + (ms.length ? ms.map((x) => x.path + ":" + x.line + " " + x.text).join("\n") : "(no matches)") });
    } else if (act.type === "semantic") {
      messages.push({
        role: "user",
        content: await semanticForAgent(act.query)
      });
    } else if (act.type === "list") {
      const fr = await fetch("/api/files");
      const fd = await fr.json();
      let names = (fd.files || []).filter((x) => x.type === "file").map((x) => x.path);
      if (act.path) names = names.filter((p) => p === act.path || p.startsWith(act.path + "/"));
      messages.push({ role: "user", content: "Files:\n" + names.slice(0, 120).join("\n") });
    } else if (act.type === "todo") {
      todos = addAgentTodo(todos, act.text);
      agentTodosSave(todos);
      renderAgentTodos(todos, []);
      messages.push({
        role: "user",
        content: "Plan step recorded. Continue."
      });
    } else if (act.type === "done") {
      planText = act.plan || act.summary || "";
      summary = act.summary;
      outcome = "done";
      break;
    } else if (act.type === "ask") {
      addMsg("GHOST", "\u2753 " + act.question);
      outcome = "asked";
      break;
    } else if (["reverse", "eco", "git"].includes(act.type)) {
      messages.push({
        role: "user",
        content: await agentToolText(act) + "\nContinue."
      });
    } else if ([
      "write",
      "edit",
      "run",
      "delete",
      "verify",
      "test",
      "mcp"
    ].includes(act.type)) {
      messages.push({ role: "user", content: "Plan mode is read-only: " + act.type.toUpperCase() + " is not allowed here. Record it as a TODO step instead, and finish with DONE plus the written plan." });
    } else {
      nudges++;
      if (nudges > 1) {
        outcome = "failed";
        break;
      }
      messages.push({ role: "user", content: "That reply had no action. Reply with exactly one action: READ, SEARCH, LIST, TODO, DONE, or ASK." });
    }
  }
  saveTrail(task, trail, (Date.now() - planT0) / 1e3);
  sendBtn.textContent = "Send";
  sendBtn.onclick = oldSend;
  agentRunning = false;
  if (outcome === "done") {
    try {
      planPath = planFilePath(/* @__PURE__ */ new Date());
      const pd = await postJson(
        "/api/file",
        {
          path: planPath,
          content: buildPlanFile(
            task,
            planText,
            todos,
            /* @__PURE__ */ new Date()
          )
        }
      );
      if (pd.error) planPath = "";
    } catch (e) {
      planPath = "";
    }
    try {
      localStorage.setItem(
        "ghostide-agent2-plan",
        JSON.stringify({
          task,
          plan: planText,
          todos,
          planPath,
          ts: Date.now()
        })
      );
    } catch (e) {
    }
    const body = addMsg("GHOST", "\u{1F4DD} Plan ready: " + (summary || task) + "\n\n" + planText + "\n\nSteps:\n" + (todos.length ? todos.map((t, i) => i + 1 + ". " + t.text).join("\n") : "(no steps recorded)") + (planPath ? "\n\nSaved as " + planPath + " - you can open and edit that file; acting on the plan uses the file's current text." : ""));
    const row = document.createElement("div");
    row.className = "optRow";
    const actBtn = document.createElement("button");
    actBtn.textContent = "\u{1F916} Act on this plan";
    actBtn.onclick = async () => {
      row.remove();
      let effective = planText;
      if (planPath) {
        try {
          const r = await fetch("/api/file?path=" + encodeURIComponent(planPath));
          const d = await r.json();
          if (!d.error && d.content) {
            const bodyText = planBodyFromFile(d.content);
            if (bodyText) effective = bodyText;
          }
        } catch (e) {
        }
      }
      runAgent(task, { plan: effective, todos, planPath });
    };
    const disBtn = document.createElement("button");
    disBtn.textContent = "Discard plan";
    disBtn.onclick = () => {
      row.remove();
      addMsg("SYSTEM", "Plan discarded. Nothing was changed.");
    };
    row.appendChild(actBtn);
    row.appendChild(disBtn);
    body.appendChild(row);
  } else if (outcome === "stopped") {
    addMsg("SYSTEM", "Planning stopped. Nothing was changed.");
  }
  postRunRecord({
    id: planRunId,
    mode: "plan",
    task,
    planPath: planPath || null,
    startedAt: planStartedAt,
    endedAt: (/* @__PURE__ */ new Date()).toISOString(),
    outcome,
    summary: summary || "",
    steps: trail.filter((t) => t.step > 0),
    approvals: [],
    filesChanged: [],
    checkpoint: null,
    skipped: []
  });
  agentPillHide();
  notifyRunDone(
    "plan",
    task,
    outcome === "done" || outcome === "asked",
    planT0
  );
}
async function openAgentReview(review) {
  const staged = review.staged;
  const deletions = review.deletions || /* @__PURE__ */ new Set();
  const checkpoints = review.checkpoints || [];
  const todos = review.todos || [];
  $("todoTitle").textContent = "\u{1F916} Agent changes - approve per file";
  const box = $("todoResults");
  box.innerHTML = '<div class="dim">Preparing diffs\u2026</div>';
  $("todoPanel").classList.remove("hidden");
  let existing = /* @__PURE__ */ new Set();
  try {
    const fr = await fetch("/api/files");
    const fd = await fr.json();
    existing = new Set((fd.files || []).filter((x) => x.type === "file").map((x) => x.path));
  } catch (e) {
  }
  const approved = new Set(staged.keys());
  const approvedDel = new Set(deletions);
  box.innerHTML = "";
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = "Before anything is applied, the original files are saved as a checkpoint you can restore later (Chat options: Checkpoints).";
  box.appendChild(head);
  const applyRow = document.createElement("div");
  applyRow.className = "findRow";
  const rejectRow = document.createElement("div");
  rejectRow.className = "findRow";
  rejectRow.textContent = "\u2716 Reject all - write nothing";
  rejectRow.onclick = () => {
    $("todoPanel").classList.add("hidden");
    addMsg("SYSTEM", "Agent changes rejected - nothing was written.");
  };
  function refreshApply() {
    applyRow.textContent = "\u2713 Apply approved (" + approved.size + " of " + staged.size + " file(s)" + (deletions.size ? ", " + approvedDel.size + " of " + deletions.size + " deletion(s)" : "") + ")";
  }
  applyRow.onclick = async () => {
    $("todoPanel").classList.add("hidden");
    const originals = {};
    const deletedOriginals = {};
    async function originalOf(p) {
      try {
        const r = await fetch("/api/file?path=" + encodeURIComponent(p));
        const d = await r.json();
        return d.error ? null : d.content;
      } catch (e) {
        return null;
      }
    }
    const runOriginals = review.runOriginals || {};
    for (const p of approved)
      originals[p] = p in runOriginals ? runOriginals[p] : await originalOf(p);
    for (const p of approvedDel)
      deletedOriginals[p] = p in runOriginals ? runOriginals[p] : await originalOf(p);
    let ckptPath = "";
    if (approved.size || approvedDel.size) {
      const payload = buildDiskCheckpoint(
        review.task || "",
        originals,
        deletedOriginals
      );
      if (review.runCkptPath) {
        ckptPath = review.runCkptPath;
        for (const [p, c] of Object.entries(runOriginals)) {
          if ((review.deletions || /* @__PURE__ */ new Set()).has(p)) {
            if (!(p in payload.deleted))
              payload.deleted[p] = c;
          } else if (!(p in payload.files)) {
            payload.files[p] = c;
          }
        }
        payload.runId = review.runId || null;
        payload.run = true;
        payload.skipped = (review.runSkipped || []).slice();
      } else {
        ckptPath = checkpointFileName(/* @__PURE__ */ new Date());
      }
      const cd = await postJson(
        "/api/file",
        { path: ckptPath, content: JSON.stringify(payload) }
      );
      if (!cd.error) {
        const idx = ckptIndexLoad();
        const entry = {
          path: ckptPath,
          created: payload.created,
          task: payload.task,
          files: Object.keys(payload.files).concat(Object.keys(payload.deleted)),
          run: !!payload.run
        };
        const at = idx.findIndex((x) => x.path === ckptPath);
        if (at >= 0) idx[at] = entry;
        else idx.unshift(entry);
        ckptIndexSave(idx);
      } else ckptPath = "";
    }
    let n = 0;
    const appliedChanges = [];
    for (const [p, c] of staged) {
      if (!approved.has(p)) continue;
      const d = await postJson(
        "/api/file",
        { path: p, content: c }
      );
      if (!d.error) {
        n++;
        appliedChanges.push({
          path: p,
          kind: originals[p] == null ? "created" : "modified"
        });
        if (p === currentFile) await reloadCurrentFromDisk();
        else if (tabStates.has(p)) tabStates.delete(p);
      }
    }
    let nd = 0;
    for (const p of approvedDel) {
      const d = await postJson("/api/file/delete", { path: p });
      if (d && !d.error) {
        nd++;
        appliedChanges.push({ path: p, kind: "deleted" });
      }
    }
    loadFiles();
    addMsg("SYSTEM", "Agent changes applied: " + n + " file(s) saved" + (nd ? ", " + nd + " deleted" : "") + (ckptPath ? ". Undo point saved: " + ckptPath + " (Chat options: Checkpoints)." : "."));
    try {
      const vd = await postJson("/api/verify/run", {});
      if (vd && !vd.error && vd.checks) {
        const probs = vd.checks.problems || [];
        addMsg("SYSTEM", "\u{1F50D} Post-apply verify: " + vd.evidence.level + " - " + vd.checks.checked + " checked, " + probs.length + " problem(s); tests " + vd.tests.passed + "/" + vd.tests.total + " passed.");
        if (probs.length)
          askGhostWith(
            "Fix the verify problems",
            "The applied changes left " + probs.length + " verify problem(s): " + probs.slice(0, 5).map((p) => p.path + ":" + (p.line || 1) + " " + (p.message || "")).join("; ") + ". Fix them."
          );
      }
    } catch (e) {
    }
    if (ckptPath && appliedChanges.length)
      openRunReview({
        task: review.task || "",
        runId: review.runId || null,
        ckptPath,
        changes: appliedChanges,
        skipped: (review.runSkipped || []).slice()
      });
  };
  refreshApply();
  box.appendChild(applyRow);
  box.appendChild(rejectRow);
  if (checkpoints.length) {
    const cpHead = document.createElement("div");
    cpHead.className = "dim";
    cpHead.textContent = "\u26C9 Checkpoints from this task - restore rolls the STAGED changes back to that step (nothing on disk changes until you apply):";
    box.appendChild(cpHead);
    for (const cp of checkpoints) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = "\u26C9 #" + cp.n + " step " + cp.step + ": " + cp.label + " - tap to restore staged state";
      row.onclick = () => {
        const restored = makeAgentCheckpoint(
          cp.n,
          cp.label,
          cp.step,
          cp.staged,
          cp.deletions,
          cp.todos
        );
        openAgentReview({
          staged: new Map(Object.entries(restored.staged)),
          deletions: new Set(restored.deletions),
          checkpoints,
          todos: restored.todos,
          task: review.task
        });
        addMsg("SYSTEM", "Staged state restored to checkpoint #" + cp.n + " (" + cp.label + ").");
      };
      box.appendChild(row);
    }
  }
  for (const [p, c] of staged) {
    let label = function() {
      row.textContent = (approved.has(p) ? "\u2611 " : "\u2610 ") + p + (existing.has(p) ? "" : " (new file)");
    };
    const row = document.createElement("div");
    row.className = "findRow";
    label();
    row.onclick = () => {
      if (approved.has(p)) approved.delete(p);
      else approved.add(p);
      label();
      refreshApply();
    };
    box.appendChild(row);
    const diffRow = document.createElement("div");
    diffRow.className = "findRow";
    diffRow.textContent = "   \u{1F441} view diff for " + p;
    diffRow.onclick = async () => {
      const d = await postJson(
        "/api/diff-text",
        { path: p, content: c }
      );
      pendingRefactor = null;
      $("diffApply").classList.add("hidden");
      $("diffDiscard").classList.add("hidden");
      $("diffTitle").textContent = "Agent diff: " + p;
      $("diffOut").textContent = d.diff || "(no differences)";
      $("diffPanel").classList.remove("hidden");
    };
    box.appendChild(diffRow);
  }
  for (const p of deletions) {
    let dlabel = function() {
      row.textContent = (approvedDel.has(p) ? "\u2611 " : "\u2610 ") + "\u{1F5D1} delete " + p;
    };
    const row = document.createElement("div");
    row.className = "findRow";
    dlabel();
    row.onclick = () => {
      if (approvedDel.has(p)) approvedDel.delete(p);
      else approvedDel.add(p);
      dlabel();
      refreshApply();
    };
    box.appendChild(row);
  }
}
async function restoreDiskCheckpoint(entry) {
  const r = await fetch("/api/file?path=" + encodeURIComponent(entry.path));
  const d = await r.json();
  if (d.error || !d.content) {
    addMsg("SYSTEM", "Checkpoint file is missing: " + entry.path);
    return;
  }
  let payload = null;
  try {
    payload = JSON.parse(d.content);
  } catch (e) {
  }
  if (!payload || payload.kind !== "ghostide-checkpoint") {
    addMsg("SYSTEM", "That file is not a GhostIDE checkpoint.");
    return;
  }
  let n = 0;
  for (const [p, content] of Object.entries(payload.files || {})) {
    if (content == null) {
      const dd = await postJson("/api/file/delete", { path: p });
      if (dd && !dd.error) n++;
    } else {
      const wd = await postJson("/api/file", { path: p, content });
      if (!wd.error) n++;
    }
  }
  for (const [p, content] of Object.entries(payload.deleted || {})) {
    if (content != null) {
      const wd = await postJson("/api/file", { path: p, content });
      if (!wd.error) n++;
    }
  }
  loadFiles();
  if (currentFile) await reloadCurrentFromDisk();
  addMsg("SYSTEM", "Checkpoint restored: " + n + " file(s) returned to their pre-apply state (" + (payload.task || "agent task") + ").");
}
async function openRunReview(ctx) {
  const box = $("todoResults");
  $("todoTitle").textContent = "\u{1F9FE} Run review - keep or undo per file";
  box.textContent = "";
  const loadEl = document.createElement("div");
  loadEl.className = "dim";
  loadEl.textContent = "Loading the run checkpoint\u2026";
  box.appendChild(loadEl);
  $("todoPanel").classList.remove("hidden");
  let payload = null;
  try {
    const r = await fetch("/api/file?path=" + encodeURIComponent(ctx.ckptPath));
    const d = await r.json();
    if (!d.error && d.content)
      payload = JSON.parse(d.content);
  } catch (e) {
  }
  if (!payload || payload.kind !== "ghostide-checkpoint") {
    box.textContent = "";
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = "The run checkpoint is missing (" + ctx.ckptPath + "), so per-file undo is not available for this run.";
    box.appendChild(el);
    return;
  }
  payload.files = payload.files || {};
  payload.deleted = payload.deleted || {};
  const state = /* @__PURE__ */ new Map();
  for (const c of ctx.changes || []) {
    let original;
    if (c.path in payload.deleted)
      original = payload.deleted[c.path];
    else if (c.path in payload.files)
      original = payload.files[c.path];
    else continue;
    state.set(c.path, { kind: c.kind, original, done: "" });
  }
  const skipped = ctx.skipped && ctx.skipped.length ? ctx.skipped : payload.skipped || [];
  async function savePayload() {
    const left = Object.keys(payload.files).length + Object.keys(payload.deleted).length;
    if (!left) {
      await postJson(
        "/api/file/delete",
        { path: ctx.ckptPath }
      );
      ckptIndexSave(ckptIndexLoad().filter((x) => x.path !== ctx.ckptPath));
      return;
    }
    await postJson(
      "/api/file",
      {
        path: ctx.ckptPath,
        content: JSON.stringify(payload)
      }
    );
  }
  function dropEntry(p) {
    delete payload.files[p];
    delete payload.deleted[p];
  }
  async function refreshEditor(p) {
    if (p === currentFile) await reloadCurrentFromDisk();
    else if (tabStates.has(p)) tabStates.delete(p);
    loadFiles();
  }
  async function currentOf(p) {
    try {
      const r = await fetch("/api/file?path=" + encodeURIComponent(p));
      const d = await r.json();
      return d.error ? "" : d.content || "";
    } catch (e) {
      return "";
    }
  }
  async function keepFile(p) {
    const e = state.get(p);
    if (!e || e.done) return;
    dropEntry(p);
    await savePayload();
    e.done = "kept";
    addMsg("SYSTEM", "Kept " + p + " - its undo point is dropped.");
    render();
  }
  async function undoFile(p) {
    const e = state.get(p);
    if (!e || e.done) return;
    let ok = false;
    if (e.kind === "created") {
      const d = await postJson(
        "/api/file/delete",
        { path: p }
      );
      ok = !!(d && !d.error);
    } else {
      const d = await postJson(
        "/api/file",
        { path: p, content: e.original }
      );
      ok = !!(d && !d.error);
    }
    if (!ok) {
      addMsg("SYSTEM", "Undo failed for " + p + ".");
      return;
    }
    dropEntry(p);
    await savePayload();
    e.done = "undone";
    await refreshEditor(p);
    addMsg("SYSTEM", "Undid " + p + " - restored from the run checkpoint.");
    render();
  }
  async function undoHunk(p, hunk, host) {
    const e = state.get(p);
    if (!e || e.done) return;
    const current = await currentOf(p);
    const r = reverseUnifiedHunk(current, hunk);
    if (!r.ok) {
      addMsg("SYSTEM", "Hunk undo refused for " + p + ": " + r.error);
      return;
    }
    const d = await postJson(
      "/api/file",
      { path: p, content: r.content }
    );
    if (d.error) {
      addMsg("SYSTEM", "Hunk undo failed for " + p + ".");
      return;
    }
    await refreshEditor(p);
    if (r.content === e.original) {
      dropEntry(p);
      await savePayload();
      e.done = "undone";
      addMsg("SYSTEM", "Undid " + p + " - every hunk reversed, file is back to its pre-run content.");
      render();
    } else {
      addMsg("SYSTEM", "One hunk of " + p + " undone.");
      await showHunks(p, host);
    }
  }
  async function showHunks(p, host) {
    const e = state.get(p);
    host.textContent = "";
    const wait = document.createElement("div");
    wait.className = "dim";
    wait.textContent = "Computing diff\u2026";
    host.appendChild(wait);
    const current = await currentOf(p);
    const d = await postJson(
      "/api/diff-text",
      {
        path: p,
        base: e.original == null ? "" : e.original,
        content: current
      }
    );
    pendingRefactor = null;
    $("diffApply").classList.add("hidden");
    $("diffDiscard").classList.add("hidden");
    $("diffTitle").textContent = "Run diff: " + p + " (checkpoint -> now)";
    $("diffOut").textContent = d.diff || "(no differences)";
    $("diffPanel").classList.remove("hidden");
    host.textContent = "";
    const hunks = parseUnifiedDiff(d.diff || "");
    if (!hunks.length) {
      const el = document.createElement("div");
      el.className = "dim";
      el.textContent = "   (no hunks - the file matches its checkpoint)";
      host.appendChild(el);
      return;
    }
    for (const h of hunks) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = "   \u21A9 undo hunk @@ -" + h.oldStart + "," + h.oldCount + " +" + h.newStart + "," + h.newCount + " @@";
      row.onclick = () => undoHunk(p, h, host);
      host.appendChild(row);
    }
  }
  function render() {
    box.textContent = "";
    const head = document.createElement("div");
    head.className = "dim";
    head.textContent = "Run: " + (ctx.task || "agent task") + ". Keep drops a file's undo point; Undo restores the pre-run content from " + ctx.ckptPath + ".";
    box.appendChild(head);
    const pending = [...state.entries()].filter(([, e]) => !e.done);
    if (pending.length > 1) {
      const all = document.createElement("div");
      all.className = "findRow";
      all.textContent = "\u21A9 UNDO ALL (" + pending.length + " file(s) still pending)";
      all.onclick = async () => {
        for (const [p] of pending) await undoFile(p);
      };
      box.appendChild(all);
    }
    if (skipped.length) {
      const sk = document.createElement("div");
      sk.className = "dim";
      sk.textContent = "Not covered by undo (too large or binary when the run touched them): " + skipped.join(", ");
      box.appendChild(sk);
    }
    if (!state.size) {
      const el = document.createElement("div");
      el.className = "dim";
      el.textContent = "Nothing left to review - every change was kept or undone.";
      box.appendChild(el);
    }
    for (const [p, e] of state) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = (e.done === "kept" ? "\u2713 kept: " : e.done === "undone" ? "\u21A9 undone: " : e.kind === "created" ? "\uFF0B created: " : e.kind === "deleted" ? "\u{1F5D1} deleted: " : "\u270F\uFE0F modified: ") + p;
      box.appendChild(row);
      if (e.done) continue;
      const diffRow = document.createElement("div");
      diffRow.className = "findRow";
      diffRow.textContent = "   \u{1F441} diff + hunks for " + p;
      const host = document.createElement("div");
      diffRow.onclick = () => showHunks(p, host);
      box.appendChild(diffRow);
      box.appendChild(host);
      const keepRow = document.createElement("div");
      keepRow.className = "findRow";
      keepRow.textContent = "   \u2713 KEEP " + p;
      keepRow.onclick = () => keepFile(p);
      box.appendChild(keepRow);
      const undoRow = document.createElement("div");
      undoRow.className = "findRow";
      undoRow.textContent = "   \u21A9 UNDO " + p;
      undoRow.onclick = () => undoFile(p);
      box.appendChild(undoRow);
    }
  }
  render();
}
function openCheckpointsPanel() {
  $("todoTitle").textContent = "\u{1F5C2} Agent checkpoints";
  const box = $("todoResults");
  box.innerHTML = "";
  const idx = ckptIndexLoad();
  if (!idx.length) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = "No checkpoints yet. One is saved automatically before each approved agent apply.";
    box.appendChild(el);
  }
  for (const entry of idx) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = "\u26C9 " + (entry.created || "") + " - " + (entry.task || "agent task") + " (" + (entry.files || []).length + " file(s))";
    box.appendChild(row);
    const rrow = document.createElement("div");
    rrow.className = "findRow";
    rrow.textContent = "   \u21A9 Restore this checkpoint";
    rrow.onclick = async () => {
      $("todoPanel").classList.add("hidden");
      await restoreDiskCheckpoint(entry);
    };
    box.appendChild(rrow);
    const drow = document.createElement("div");
    drow.className = "findRow";
    drow.textContent = "   \u2716 Forget this checkpoint";
    drow.onclick = () => {
      ckptIndexSave(ckptIndexLoad().filter((x) => x.path !== entry.path));
      openCheckpointsPanel();
    };
    box.appendChild(drow);
    if (entry.path.includes("ckpt-run-")) {
      const vrow = document.createElement("div");
      vrow.className = "findRow";
      vrow.textContent = "   \u{1F9FE} Review run changes (keep / undo per file)";
      vrow.onclick = async () => {
        let payload = null;
        try {
          const r = await fetch("/api/file?path=" + encodeURIComponent(entry.path));
          const d = await r.json();
          if (!d.error && d.content)
            payload = JSON.parse(d.content);
        } catch (e) {
        }
        const changes = [];
        if (payload) {
          for (const [p, c] of Object.entries(payload.files || {}))
            changes.push({
              path: p,
              kind: c == null ? "created" : "modified"
            });
          for (const p of Object.keys(payload.deleted || {}))
            changes.push({ path: p, kind: "deleted" });
        }
        openRunReview({
          task: entry.task || "",
          ckptPath: entry.path,
          changes,
          skipped: payload && payload.skipped || []
        });
      };
      box.appendChild(vrow);
    }
  }
  const runsHead = document.createElement("div");
  runsHead.className = "dim";
  runsHead.textContent = "\u{1F916} Recent agent runs";
  box.appendChild(runsHead);
  const runsBox = document.createElement("div");
  const runsWait = document.createElement("div");
  runsWait.className = "dim";
  runsWait.textContent = "Loading run records\u2026";
  runsBox.appendChild(runsWait);
  box.appendChild(runsBox);
  fetch("/api/agent-runs").then((r) => r.json()).then((d) => {
    runsBox.textContent = "";
    const runs = d && d.runs || [];
    if (!runs.length) {
      const el = document.createElement("div");
      el.className = "dim";
      el.textContent = "No run records yet. One is saved each time an agent or plan run ends.";
      runsBox.appendChild(el);
      return;
    }
    for (const run of runs.slice(0, 10)) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = (run.mode === "plan" ? "\u{1F4DD} " : "\u{1F916} ") + (run.endedAt || run.startedAt || "") + " - " + (run.task || "agent task") + " (" + (run.outcome || "?") + ", " + run.files + " file(s))";
      runsBox.appendChild(row);
    }
  }).catch(() => {
    runsBox.textContent = "";
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = "Run records unavailable.";
    runsBox.appendChild(el);
  });
  $("todoPanel").classList.remove("hidden");
}
var testDefLines = {};
var lastTestFailures = [];
function noteTestRun(d) {
  try {
    localStorage.setItem(
      "ghostide.lastTests",
      JSON.stringify({
        passed: d.passed,
        failed: d.failed,
        ms: d.ms,
        at: Date.now()
      })
    );
  } catch (e) {
  }
  const chip = $("testChip");
  if (!chip) return;
  if (d.failed) {
    chip.textContent = "\u{1F9EA} \u2717 " + d.failed + " failing";
    chip.classList.remove("hidden");
    chip.onclick = () => openTests();
  } else {
    chip.classList.add("hidden");
  }
}
function lastTestLine() {
  try {
    const s = JSON.parse(
      localStorage.getItem("ghostide.lastTests") || "null"
    );
    if (!s) return "";
    return "Last run: " + s.passed + " passed, " + s.failed + " failed \xB7 " + new Date(s.at).toLocaleString();
  } catch (e) {
    return "";
  }
}
async function openTests() {
  hideTools();
  $("todoTitle").textContent = "Tests";
  const box = $("todoResults");
  box.innerHTML = '<div class="dim">Discovering tests\u2026</div>';
  $("todoPanel").classList.remove("hidden");
  const r = await fetch("/api/tests/discover");
  const d = await r.json();
  box.innerHTML = "";
  if (d.error) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = d.error;
    box.appendChild(el);
    return;
  }
  const files = d.files || [];
  testDefLines = {};
  for (const f of files)
    for (const t of f.tests || [])
      testDefLines[f.path + ":" + t.name] = t.line;
  if (!files.length) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = "No test files found (test_*.py, *_test.py, *.test.js).";
    box.appendChild(el);
    return;
  }
  const lastLine = lastTestLine();
  if (lastLine) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = lastLine;
    box.appendChild(el);
  }
  const all = document.createElement("div");
  all.className = "findRow";
  all.textContent = "\u25B6 Run all tests (" + files.length + " file(s))";
  all.onclick = () => runTests(null);
  box.appendChild(all);
  for (const f of files) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = "\u25B6 " + f.path + (f.tests && f.tests.length ? " \xB7 " + f.tests.length + " test(s)" : "");
    row.onclick = () => runTests(f.path);
    box.appendChild(row);
    for (const t of f.tests || []) {
      const tr = document.createElement("div");
      tr.className = "findRow";
      tr.textContent = "\u25B8 " + t.name;
      tr.onclick = () => runTests(f.path, t.name);
      box.appendChild(tr);
    }
  }
}
async function runTests(path, name) {
  $("todoTitle").textContent = "Tests - running\u2026";
  const box = $("todoResults");
  box.innerHTML = '<div class="dim">Running\u2026</div>';
  $("todoPanel").classList.remove("hidden");
  const body = {};
  if (path) body.path = path;
  if (name) body.name = name;
  const d = await postJson("/api/tests/run", body);
  renderTestResults(d, name ? "single test" : null);
}
function renderTestResults(d, scope) {
  const box = $("todoResults");
  box.textContent = "";
  if (d.error) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = d.error;
    box.appendChild(el);
    $("todoTitle").textContent = "Tests";
    a11yAnnounce("Tests could not run: " + d.error);
    return;
  }
  noteTestRun(d);
  a11yAnnounce("Tests finished: " + d.passed + " passed, " + d.failed + " failed.");
  lastTestFailures = (d.results || []).filter((r) => r.status !== "pass").map((r) => ({ file: r.file, name: r.name }));
  $("todoTitle").textContent = "Tests" + (scope ? " (" + scope + ")" : "") + ": " + d.passed + " passed, " + d.failed + " failed (" + d.ms + " ms)";
  if (lastTestFailures.length && scope !== "failed re-run") {
    const rr = document.createElement("div");
    rr.className = "findRow";
    rr.textContent = "\u21BB Re-run " + lastTestFailures.length + " failed test(s) only";
    rr.onclick = rerunFailedTests;
    box.appendChild(rr);
  }
  if (!d.results.length) {
    const el = document.createElement("div");
    el.className = "dim";
    el.textContent = "No tests ran.";
    box.appendChild(el);
    return;
  }
  for (const r of d.results) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = (r.status === "pass" ? "\u2713 " : "\u2717 ") + r.name + " \xB7 " + r.file + (r.line ? ":" + r.line : "") + (r.message ? " - " + String(r.message).slice(0, 120) : "");
    row.onclick = async () => {
      $("todoPanel").classList.add("hidden");
      if (r.file !== currentFile) await openFile(r.file);
      const ln = r.line || testDefLines[r.file + ":" + r.name];
      if (ln) jumpToLine(ln);
    };
    box.appendChild(row);
  }
}
async function rerunFailedTests() {
  const fails = lastTestFailures.slice();
  if (!fails.length) return;
  $("todoTitle").textContent = "Tests - re-running\u2026";
  const box = $("todoResults");
  box.innerHTML = '<div class="dim">Re-running ' + fails.length + " failed test(s)\u2026</div>";
  const merged = { results: [], passed: 0, failed: 0, ms: 0 };
  for (const f of fails) {
    const d = await postJson(
      "/api/tests/run",
      { path: f.file, name: f.name }
    );
    if (d.error) {
      merged.results.push({
        name: f.name,
        file: f.file,
        line: null,
        status: "fail",
        message: d.error
      });
      merged.failed++;
      continue;
    }
    for (const r of d.results) merged.results.push(r);
    merged.passed += d.passed;
    merged.failed += d.failed;
    merged.ms += d.ms || 0;
  }
  renderTestResults(merged, "failed re-run");
}
$("toolTests").onclick = openTests;
async function maybeRunTestsOnSave(savedPath) {
  if (!settings.testOnSave || !savedPath) return;
  try {
    const r = await fetch("/api/tests/discover");
    const d = await r.json();
    if (d.error || !d.files || !d.files.length) return;
    const stem = savedPath.split("/").pop().replace(/\.\w+$/, "");
    const related = d.files.filter((f) => f.path === savedPath || f.path.includes(stem));
    if (!related.length) return;
    let failed = 0;
    let passed = 0;
    for (const f of related) {
      const rd = await postJson(
        "/api/tests/run",
        { path: f.path }
      );
      if (rd.error) return;
      passed += rd.passed;
      failed += rd.failed;
    }
    const chip = $("testChip");
    if (failed) {
      chip.textContent = "\u{1F9EA} \u2717 " + failed + " failing";
      chip.classList.remove("hidden");
      chip.onclick = () => openTests();
    } else {
      chip.classList.add("hidden");
      setSaveState("saved \xB7 tests \u2713 " + passed + " passed");
    }
  } catch (e) {
  }
}
var debugSession = null;
var debugRelFile = null;
function debugShowPanel(show) {
  $("debugPanel").classList.toggle("hidden", !show);
}
function renderDebugEvent(ev) {
  const out = $("debugOut");
  if (ev.stdout) out.textContent += ev.stdout;
  if (ev.event === "stopped") {
    $("debugStatus").textContent = "\u23F8 Stopped at " + (debugRelFile || "") + ":" + ev.line + " in " + (ev.func || "");
    const lines = Object.keys(ev.vars || {}).sort().map(
      (k) => k + " = " + ev.vars[k]
    );
    $("debugVars").textContent = lines.length ? lines.join("\n") : "(no local variables)";
    const rel = debugRelFile;
    (async () => {
      if (rel && rel !== currentFile) await openFile(rel);
      jumpToLine(ev.line);
    })();
  } else if (ev.event === "exited") {
    $("debugStatus").textContent = ev.error ? "\u{1F4A5} Exited with an error (see output)" : "\u{1F3C1} Finished";
    if (ev.error) out.textContent += "\n" + ev.error;
    $("debugVars").textContent = "";
    debugSession = null;
  } else {
    $("debugStatus").textContent = "Debugger did not respond in time.";
  }
  out.scrollTop = out.scrollHeight;
}
async function startDebug() {
  if (!currentFile) {
    alert("Open a Python file first.");
    return;
  }
  if (!currentFile.endsWith(".py")) {
    alert("The debugger runs Python files (desktop build).");
    return;
  }
  hideTools();
  debugRelFile = currentFile;
  $("debugTitle").textContent = "\u{1F41B} Debug: " + currentFile;
  $("debugOut").textContent = "";
  $("debugVars").textContent = "";
  $("debugStatus").textContent = "Starting\u2026";
  debugShowPanel(true);
  const bps = [...breakpoints.get(currentFile) || []];
  const d = await postJson(
    "/api/debug/start",
    { path: currentFile, breakpoints: bps }
  );
  if (d.error) {
    $("debugStatus").textContent = d.error;
    return;
  }
  debugSession = d.session;
  renderDebugEvent(d.event);
}
async function debugCmd(cmd2) {
  if (!debugSession) return;
  $("debugStatus").textContent = "\u2026";
  const d = await postJson(
    "/api/debug/cmd",
    { session: debugSession, cmd: cmd2 }
  );
  if (d.error) {
    $("debugStatus").textContent = d.error;
    return;
  }
  renderDebugEvent(d.event);
}
$("toolDebug").onclick = startDebug;
$("dbgContinue").onclick = () => debugCmd("continue");
$("dbgNext").onclick = () => debugCmd("next");
$("dbgStep").onclick = () => debugCmd("step");
$("dbgReturn").onclick = () => debugCmd("return");
$("dbgStop").onclick = async () => {
  if (debugSession)
    await postJson("/api/debug/stop", { session: debugSession });
  debugSession = null;
  $("debugStatus").textContent = "\u23F9 Stopped";
  $("debugVars").textContent = "";
};
$("debugClose").onclick = () => debugShowPanel(false);
var FIX_MAX_ROUNDS = 3;
var FIX_MAX_STEPS = 10;
async function runTestsAll() {
  return postJson("/api/tests/run", {});
}
async function runFixLoop() {
  if (agentRunning) {
    addMsg("SYSTEM", "An agent task is already running.");
    return;
  }
  if (anyOpenDirty()) {
    addMsg("SYSTEM", "Fix-my-tests works from the saved files - save your open edits first.");
    return;
  }
  let res = await runTestsAll();
  if (res.error) {
    addMsg("SYSTEM", "Fix my tests: " + res.error);
    return;
  }
  if (!res.results || !res.results.length) {
    addMsg("SYSTEM", "No tests found in this project.");
    return;
  }
  if (!res.failed) {
    addMsg("GHOST", "\u2705 Your tests already pass (" + res.passed + " of " + res.results.length + "). Nothing to fix.");
    return;
  }
  agentRunning = true;
  agentStop = false;
  const fixT0 = Date.now();
  const sendBtn = $("chatSend");
  const oldSend = sendBtn.onclick;
  sendBtn.textContent = "\u25A0 Stop fixing";
  sendBtn.onclick = () => {
    agentStop = true;
  };
  const backups = /* @__PURE__ */ new Map();
  const log = [];
  const note = (s) => {
    log.push(s);
    addMsg("SYSTEM", s);
  };
  note("\u{1F6E0} Fix-my-tests: " + res.failed + " failing of " + res.results.length + ". Up to " + FIX_MAX_ROUNDS + " repair rounds. Writes apply as the agent makes them, each one recoverable (Local History + the Undo button in the final report).");
  let outcome = "gaveup";
  let prevFailed = res.failed;
  const touched = /* @__PURE__ */ new Set();
  for (let round = 1; round <= FIX_MAX_ROUNDS; round++) {
    if (thermalWatchdog() === "stop") {
      note("\u{1F321} Stopped: the device reached severe heat. (Thermal guard.)");
      agentStop = true;
    }
    if (agentStop) {
      outcome = "stopped";
      break;
    }
    const failures = res.results.filter(
      (r) => r.status === "fail"
    );
    const failText = failures.map((f) => "- " + f.name + " in " + f.file + (f.line ? " line " + f.line : "") + (f.message ? ": " + f.message : "")).join("\n");
    note("\u{1F501} Round " + round + ": handing " + failures.length + " failure(s) to Ghost.");
    const roundStart = /* @__PURE__ */ new Map();
    const roundFiles = /* @__PURE__ */ new Map();
    async function readRound(path) {
      if (roundFiles.has(path)) return roundFiles.get(path);
      const r = await fetch("/api/file?path=" + encodeURIComponent(path));
      const d = await r.json();
      if (d.error) return null;
      roundFiles.set(path, d.content);
      return d.content;
    }
    const messages = [
      { role: "system", content: BEHAVIOR.systemPrompt + "\n\n" + AGENT_RULES },
      { role: "user", content: "Fix the failing tests below by fixing the SOURCE code. Do not edit the tests themselves unless a test is plainly wrong. Work in the agent protocol: READ files before rewriting them, WRITE complete fixed files, CHECK, then DONE.\n\nFailing tests:\n" + failText }
    ];
    let nudges = 0;
    let roundDone = false;
    for (let step = 1; step <= FIX_MAX_STEPS; step++) {
      if (agentStop) break;
      let reply = "";
      try {
        reply = await collectChat(messages, 2048);
      } catch (e) {
        note("Round " + round + ": model call failed: " + e);
        break;
      }
      messages.push({ role: "assistant", content: reply });
      const act = parseAgentAction(reply);
      if (act.type === "read") {
        const content = await readRound(act.path);
        messages.push({ role: "user", content: content == null ? "READ failed: " + act.path + " does not exist." : "Content of " + act.path + ":\n```\n" + content.slice(0, 12e3) + "\n```" });
      } else if (act.type === "write") {
        if (!roundStart.has(act.path)) {
          const cur = await readRound(act.path);
          roundStart.set(act.path, cur);
          if (!backups.has(act.path)) backups.set(act.path, cur);
        }
        roundFiles.set(act.path, act.content);
        touched.add(act.path);
        const sd = await postJson(
          "/api/file",
          { path: act.path, content: act.content }
        );
        addMsg("SYSTEM", "\u270F\uFE0F Applied fix to " + act.path + (sd.error ? " - SAVE FAILED: " + sd.error : ""));
        messages.push({ role: "user", content: "Applied " + act.path + ". Continue." });
      } else if (act.type === "check") {
        const notes = [];
        for (const [p, c] of roundFiles) {
          const d = await postJson(
            "/api/check-content",
            { path: p, content: c }
          );
          notes.push(p + ": " + (d.ok === true ? "OK" : d.ok === false ? "PROBLEM " + (d.message || "") : "skipped"));
        }
        messages.push({ role: "user", content: "Check results:\n" + notes.join("\n") + "\nFix problems with another WRITE, or DONE." });
      } else if (act.type === "done") {
        roundDone = true;
        break;
      } else if (act.type === "ask") {
        addMsg("GHOST", "\u2753 " + act.question);
        outcome = "asked";
        break;
      } else {
        nudges++;
        if (nudges > 1) break;
        messages.push({ role: "user", content: "That reply had no action. Reply with exactly one action: READ, WRITE, CHECK, DONE, or ASK." });
      }
    }
    if (outcome === "asked" || agentStop) {
      if (agentStop) outcome = "stopped";
      break;
    }
    void roundDone;
    res = await runTestsAll();
    if (res.error) {
      note("Re-run failed: " + res.error);
      break;
    }
    note("Round " + round + " result: " + prevFailed + " \u2192 " + res.failed + " failing (" + res.passed + " passing).");
    if (touched.has(currentFile)) reloadCurrentFromDisk();
    loadFiles();
    if (res.failed === 0) {
      outcome = "green";
      break;
    }
    if (res.failed > prevFailed) {
      for (const [p, content] of roundStart) {
        if (content == null) continue;
        await postJson("/api/file", { path: p, content });
      }
      note("Round " + round + " made things worse - its changes were reverted.");
      outcome = "worse";
      res = await runTestsAll();
      break;
    }
    prevFailed = res.failed;
  }
  sendBtn.textContent = "Send";
  sendBtn.onclick = oldSend;
  agentRunning = false;
  const verdict = outcome === "green" ? "\u2705 All tests pass now (" + res.passed + " of " + res.results.length + ")." : outcome === "stopped" ? "\u23F9 Stopped. Tests still failing: " + res.failed + "." : outcome === "asked" ? "\u2753 Ghost stopped to ask a question (above)." : "\u{1F9EF} Still " + res.failed + " failing after the loop. The attempt log above shows every round.";
  addMsg("GHOST", "\u{1F6E0} Fix-my-tests: " + verdict);
  openFixReport(log, verdict, backups, touched);
  notifyRunDone(
    "tests",
    "Fix my tests",
    outcome === "green",
    fixT0
  );
}
function openFixReport(log, verdict, backups, touched) {
  $("todoTitle").textContent = "\u{1F6E0} Fix-my-tests report";
  const box = $("todoResults");
  box.innerHTML = "";
  $("todoPanel").classList.remove("hidden");
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = verdict + " Files changed: " + (touched.size ? [...touched].join(", ") : "none");
  box.appendChild(head);
  for (const line of log) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = line;
    box.appendChild(row);
  }
  if (backups.size) {
    const undo2 = document.createElement("div");
    undo2.className = "findRow";
    undo2.textContent = "\u21A9 Undo all loop changes (restore " + backups.size + " file(s))";
    undo2.onclick = async () => {
      for (const [p, content] of backups) {
        if (content == null) continue;
        await postJson("/api/file", { path: p, content });
      }
      if (touched.has(currentFile)) reloadCurrentFromDisk();
      loadFiles();
      $("todoPanel").classList.add("hidden");
      addMsg("SYSTEM", "Fix-my-tests changes undone.");
    };
    box.appendChild(undo2);
  }
}
$("toolFix").onclick = () => {
  hideTools();
  runFixLoop();
};
function parseDiff(diff) {
  const files = [];
  let cur = null;
  let newLine = 0;
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) {
      cur = null;
      continue;
    }
    if (line.startsWith("+++ ")) {
      const p = line.slice(4).trim();
      if (p === "/dev/null") {
        cur = null;
        continue;
      }
      cur = { file: p.replace(/^b\//, ""), additions: [] };
      files.push(cur);
      continue;
    }
    const h = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (h) {
      newLine = parseInt(h[1], 10);
      continue;
    }
    if (!cur) continue;
    if (line.startsWith("+") && !line.startsWith("+++")) {
      cur.additions.push({ line: newLine, text: line.slice(1) });
      newLine++;
    } else if (line.startsWith("-") || line.startsWith("\\")) {
    } else {
      newLine++;
    }
  }
  return files;
}
var REVIEW_RULES = [
  {
    kind: "secret",
    sev: 3,
    re: /\bAKIA[0-9A-Z]{16}\b/,
    msg: "Possible AWS access key ID in plain text."
  },
  {
    kind: "secret",
    sev: 3,
    re: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}/,
    msg: "Possible GitHub token in plain text."
  },
  {
    kind: "secret",
    sev: 3,
    re: /\bsk-[A-Za-z0-9]{20,}\b/,
    msg: "Possible API secret key (sk- style) in plain text."
  },
  {
    kind: "secret",
    sev: 3,
    re: /BEGIN (RSA |EC |DSA |OPENSSH )?PRIVATE KEY/,
    msg: "A private key is about to be committed."
  },
  {
    kind: "secret",
    sev: 3,
    re: /(api[_-]?key|access[_-]?key|private[_-]?key|secret|token|passwd|password|pwd)\b\s*[:=]\s*["'][^"'\s]{7,}["']/i,
    skip: /["'](your[-_ ]|xxx|changeme|todo|placeholder)/i,
    msg: "Hardcoded credential in a string literal. Prefer an environment variable or an uncommitted local config."
  },
  {
    kind: "bug",
    sev: 2,
    re: /\beval\s*\(|\bexec\s*\(/,
    msg: "eval/exec runs text as code: dangerous with anything but fully trusted input."
  },
  {
    kind: "bug",
    sev: 2,
    re: /^\s*except\s*:/,
    msg: "Bare except swallows every error, including real bugs. Catch a specific exception."
  },
  {
    kind: "bug",
    sev: 2,
    re: /def\s+\w+\s*\([^)]*=\s*(\[\]|\{\})/,
    msg: "Mutable default argument: one list/dict shared across every call. Default to None instead."
  },
  {
    kind: "bug",
    sev: 2,
    re: /shell\s*=\s*True/,
    msg: "shell=True plus any interpolated value is a command injection risk."
  },
  {
    kind: "bug",
    sev: 2,
    re: /pickle\.loads?\s*\(/,
    msg: "Unpickling data you did not create runs arbitrary code."
  },
  {
    kind: "bug",
    sev: 1,
    re: /\.innerHTML\s*=/,
    msg: "innerHTML assignment: if the value carries user data, that is an XSS hole. Prefer textContent."
  },
  {
    kind: "dead",
    sev: 1,
    re: /^\s*(#|\/\/)\s*(def |function |return\b|if\s|for\s|while\s|import |from |var |let |const |class |print\(|console\.)/,
    msg: "Commented-out code. Delete it; git remembers."
  },
  {
    kind: "debug",
    sev: 1,
    re: /\bdebugger\s*;/,
    msg: "A debugger statement is still in here."
  },
  {
    kind: "debug",
    sev: 1,
    re: /\bconsole\.log\s*\(/,
    exts: ["js", "mjs", "ts", "tsx", "jsx"],
    msg: "console.log left in (fine while debugging, noisy in a commit)."
  },
  {
    kind: "debug",
    sev: 1,
    re: /(^|\s)print\s*\(/,
    exts: ["py"],
    skipFile: /test/i,
    msg: "print() left in (fine while debugging, noisy in a commit)."
  },
  {
    kind: "todo",
    sev: 0,
    re: /\b(TODO|FIXME|XXX|HACK)\b/,
    msg: "New TODO/FIXME marker added."
  }
];
function reviewDiff(diff) {
  const findings = [];
  const seen = /* @__PURE__ */ new Set();
  for (const f of parseDiff(diff)) {
    const ext = (f.file.split(".").pop() || "").toLowerCase();
    for (const add of f.additions) {
      for (const rule of REVIEW_RULES) {
        if (rule.exts && !rule.exts.includes(ext)) continue;
        if (rule.skipFile && rule.skipFile.test(f.file)) continue;
        if (rule.skip && rule.skip.test(add.text)) continue;
        if (!rule.re.test(add.text)) continue;
        const snippet2 = add.text.trim().slice(0, 120);
        let hash2 = 0;
        const key = f.file + "|" + add.line + "|" + rule.kind + "|" + snippet2;
        for (let i = 0; i < key.length; i++) {
          hash2 = hash2 * 31 + key.charCodeAt(i) | 0;
        }
        const id = "r" + (hash2 >>> 0).toString(36);
        if (seen.has(id)) continue;
        seen.add(id);
        findings.push({
          id,
          file: f.file,
          line: add.line,
          kind: rule.kind,
          sev: rule.sev,
          msg: rule.msg,
          snippet: snippet2
        });
      }
    }
  }
  findings.sort((a, b) => b.sev - a.sev || a.file.localeCompare(b.file) || a.line - b.line);
  return findings;
}
window.__ghostReview = reviewDiff;
function reviewDismissed() {
  try {
    return new Set(JSON.parse(
      localStorage.getItem("ghostide-review-dismissed") || "[]"
    ));
  } catch (e) {
    return /* @__PURE__ */ new Set();
  }
}
function reviewDismiss(id) {
  const s = reviewDismissed();
  s.add(id);
  localStorage.setItem(
    "ghostide-review-dismissed",
    JSON.stringify([...s].slice(-300))
  );
}
var reviewLastDiff = "";
async function openReview() {
  $("reviewPanel").classList.remove("hidden");
  $("reviewTitle").textContent = "\u{1F50D} Pre-commit review";
  $("reviewOut").innerHTML = '<div class="dim">Scanning the diff\u2026</div>';
  $("reviewAiOut").textContent = "";
  const r = await fetch("/api/git/diff-all");
  const d = await r.json();
  if (d.repo === false || d.error) {
    $("reviewOut").innerHTML = '<div class="dim">Not a git repo (or git unavailable here).</div>';
    return;
  }
  if (!d.diff || !d.diff.trim()) {
    $("reviewOut").innerHTML = '<div class="dim">No changes to review.</div>';
    return;
  }
  reviewLastDiff = d.diff;
  const dismissed = reviewDismissed();
  const findings = reviewDiff(d.diff).filter((f) => !dismissed.has(f.id));
  const out = $("reviewOut");
  out.innerHTML = "";
  if (!findings.length) {
    out.innerHTML = '<div class="reviewClean">\u2705 Nothing flagged by the rules scan (secrets, bug risks, dead code). Ask Ghost for a second opinion any time.</div>';
    return;
  }
  const sevName = ["note", "low", "risk", "SECRET"];
  const sevClass = ["sev0", "sev1", "sev2", "sev3"];
  for (const f of findings) {
    const row = document.createElement("div");
    row.className = "reviewRow";
    const chip = document.createElement("span");
    chip.className = "revSev " + sevClass[f.sev];
    chip.textContent = f.kind === "secret" ? "SECRET" : sevName[f.sev];
    const jump = document.createElement("button");
    jump.className = "revJump";
    jump.textContent = f.file + ":" + f.line;
    jump.onclick = async () => {
      await openFile(f.file);
      if (currentFile === f.file) jumpToLine(f.line);
    };
    const msg = document.createElement("span");
    msg.textContent = f.msg;
    const snip = document.createElement("div");
    snip.className = "revSnip";
    snip.textContent = f.snippet;
    const dis = document.createElement("button");
    dis.textContent = "\u2715 Dismiss";
    dis.onclick = () => {
      reviewDismiss(f.id);
      row.remove();
    };
    row.append(chip, jump, msg, dis, snip);
    out.appendChild(row);
  }
}
$("gitReview").onclick = openReview;
$("reviewClose").onclick = () => $("reviewPanel").classList.add("hidden");
$("reviewAiBtn").onclick = async () => {
  if (!modelUp) {
    alert("Start the model first.");
    return;
  }
  if (!reviewLastDiff) {
    alert("Run the review first.");
    return;
  }
  $("reviewAiOut").textContent = "Ghost is reading the diff\u2026";
  try {
    const text = await collectChat([
      { role: "system", content: "You are a strict but fair code reviewer. Read the diff and report real issues only: bugs, security risks, dead code. Anchor each point as file:line. If the diff is clean, say so in one line. No praise, no filler." },
      { role: "user", content: "Review this diff:\n\n" + reviewLastDiff.slice(0, 7e3) }
    ], 700);
    $("reviewAiOut").textContent = text;
  } catch (e) {
    $("reviewAiOut").textContent = "AI review failed: " + e;
  }
};
var rdCurrentEntry = null;
async function rdSearch() {
  const q = $("rdQuery").value.trim();
  $("rdEntry").classList.add("hidden");
  const box = $("rdResults");
  if (!q) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML = '<div class="dim">Searching\u2026</div>';
  try {
    const r = await fetch("/api/refdocs/search?q=" + encodeURIComponent(q));
    const d = await r.json();
    box.innerHTML = "";
    if (!d.results.length) {
      box.innerHTML = '<div class="dim">No matches in the bundled reference.</div>';
      return;
    }
    for (const res of d.results) {
      const row = document.createElement("div");
      row.className = "ctxRow";
      row.textContent = (res.lang === "py" ? "\u{1F40D} " : "\u{1F7E8} ") + res.title + " \u2014 " + res.summary;
      row.onclick = () => rdOpen(res.id);
      box.appendChild(row);
    }
  } catch (e) {
    box.innerHTML = '<div class="dim">Search failed: ' + e + "</div>";
  }
}
async function rdOpen(id) {
  try {
    const r = await fetch("/api/refdocs/get?id=" + encodeURIComponent(id));
    const d = await r.json();
    if (d.error) {
      alert(d.error);
      return;
    }
    rdCurrentEntry = d.entry;
    $("rdEntryTitle").textContent = d.entry.title;
    $("rdEntryBody").textContent = d.entry.body;
    $("rdEntry").classList.remove("hidden");
    $("rdResults").innerHTML = "";
  } catch (e) {
    alert("Could not open the page: " + e);
  }
}
$("toolRefdocs").onclick = () => {
  hideTools();
  $("rdPanel").classList.remove("hidden");
  $("rdQuery").focus();
};
$("rdClose").onclick = () => $("rdPanel").classList.add("hidden");
$("rdSearchBtn").onclick = rdSearch;
$("rdQuery").addEventListener("keydown", (e) => {
  if (e.key === "Enter") rdSearch();
});
$("rdBack").onclick = () => {
  $("rdEntry").classList.add("hidden");
  rdSearch();
};
$("rdAsk").onclick = () => {
  if (!rdCurrentEntry) return;
  $("rdPanel").classList.add("hidden");
  $("chatText").value = "Answer from this reference page, not from memory.\n\n--- " + rdCurrentEntry.title + " ---\n" + rdCurrentEntry.body.slice(0, 3e3) + "\n\nMy question: ";
  $("chatText").focus();
};
function sliceStats(files, opts) {
  let kept = 0, dropped = 0, keptToks = 0, droppedToks = 0;
  for (const f of files) {
    const toks = f.tokens || 0;
    let drop = false;
    if (opts.skipTests && (/(^|\/)(tests?|__tests__)(\/|$)/i.test(f.path) || /(^|\/)test[_-]/.test(f.path) || /[_-](test|spec)\.[a-z0-9]+$/i.test(f.path)))
      drop = true;
    if (opts.skipDocs && /\.md$/i.test(f.path)) drop = true;
    if (opts.skipLocks && f.lock) drop = true;
    if (opts.maxBytes && f.bytes > opts.maxBytes) drop = true;
    if (opts.prefix && !f.path.startsWith(opts.prefix))
      drop = true;
    if (drop) {
      dropped++;
      droppedToks += toks;
    } else {
      kept++;
      keptToks += toks;
    }
  }
  return { kept, dropped, keptToks, droppedToks };
}
function fitWindow(files, budget) {
  const sorted = [...files].sort(
    (x, y) => (y.tokens || 0) - (x.tokens || 0)
  );
  let used = 0, inside = 0;
  for (const f of sorted) {
    const toks = f.tokens || 0;
    if (used + toks <= budget) {
      used += toks;
      inside++;
    }
  }
  return { used, inside, outside: files.length - inside };
}
window.__ghostCtx = { sliceStats, fitWindow };
var ctxStatsData = null;
function renderCtx() {
  if (!ctxStatsData) return;
  const d = ctxStatsData;
  $("ctxSummary").textContent = d.fileCount + " text files \xB7 " + fmtSize(d.totalBytes) + " \xB7 \u2248 " + d.totalTokens.toLocaleString() + " tokens if Ghost read everything";
  const heat = $("ctxHeat");
  heat.innerHTML = "";
  const max = Math.max(1, ...d.files.map((f) => f.tokens || 0));
  for (const f of d.files.slice(0, 140)) {
    const tile = document.createElement("div");
    tile.className = "ctxTile";
    const ratio = (f.tokens || 0) / max;
    tile.style.background = "hsl(" + Math.round(210 - 190 * ratio) + ", 65%, " + (26 + Math.round(14 * ratio)) + "%)";
    tile.style.flexGrow = String(1 + Math.round(ratio * 5));
    tile.textContent = f.path.split("/").pop();
    tile.title = f.path + " \xB7 \u2248 " + (f.tokens === null ? "?" : f.tokens.toLocaleString()) + " tokens \xB7 " + fmtSize(f.bytes);
    tile.onclick = () => openFile(f.path);
    heat.appendChild(tile);
  }
  const list = $("ctxList");
  list.innerHTML = "";
  for (const f of d.files.slice(0, 30)) {
    const row = document.createElement("div");
    row.className = "ctxRow";
    const pct = d.totalTokens ? ((f.tokens || 0) / d.totalTokens * 100).toFixed(1) : "0";
    row.textContent = f.path + " \u2014 \u2248 " + (f.tokens === null ? "too large to count" : f.tokens.toLocaleString() + " tokens") + " (" + pct + "%) \xB7 " + fmtSize(f.bytes) + (f.lock ? " \xB7 lockfile" : "");
    row.onclick = () => openFile(f.path);
    list.appendChild(row);
  }
  renderCtxSlice();
}
function renderCtxSlice() {
  if (!ctxStatsData) return;
  const opts = {
    skipTests: $("ctxSkipTests").checked,
    skipDocs: $("ctxSkipDocs").checked,
    skipLocks: $("ctxSkipLocks").checked,
    maxBytes: parseInt($("ctxMaxSize").value, 10) || 0,
    prefix: $("ctxPrefix").value.trim()
  };
  const s = sliceStats(ctxStatsData.files, opts);
  const total = ctxStatsData.totalTokens;
  const saved = total ? Math.round(s.droppedToks / total * 100) : 0;
  $("ctxSliceOut").textContent = "Slice keeps " + s.kept + " files / \u2248 " + s.keptToks.toLocaleString() + " tokens; drops " + s.dropped + " files / \u2248 " + s.droppedToks.toLocaleString() + " tokens (" + saved + "% saved).";
  const budget = parseInt($("ctxWindow").value, 10);
  const fit = fitWindow(ctxStatsData.files, budget);
  $("ctxFitOut").textContent = "A " + budget / 1024 + "k window fits the " + fit.inside + " biggest files (\u2248 " + fit.used.toLocaleString() + " tokens); " + fit.outside + " files stay outside.";
}
async function openContextLab() {
  hideTools();
  $("ctxPanel").classList.remove("hidden");
  $("ctxTitle").textContent = "\u{1F9EA} Context lab";
  $("ctxSummary").textContent = "Counting what Ghost sees\u2026";
  try {
    const r = await fetch("/api/context/stats");
    ctxStatsData = await r.json();
    $("ctxMethod").textContent = ctxStatsData.method + " Lockfiles are counted (GhostSlice counts them too) and can be sliced out below.";
    renderCtx();
  } catch (e) {
    $("ctxSummary").textContent = "Context lab failed: " + e;
  }
}
$("toolContext").onclick = openContextLab;
$("ctxRefresh").onclick = openContextLab;
$("ctxClose").onclick = () => $("ctxPanel").classList.add("hidden");
for (const id of [
  "ctxSkipTests",
  "ctxSkipDocs",
  "ctxSkipLocks",
  "ctxMaxSize",
  "ctxWindow"
]) {
  $(id).onchange = renderCtxSlice;
}
$("ctxPrefix").oninput = renderCtxSlice;
function emErrorLine(text) {
  const lines = String(text).split("\n").map((s) => s.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/(Error|Exception|error:|SyntaxError|Traceback)/.test(lines[i])) return lines[i];
  }
  return lines[lines.length - 1] || "";
}
function emSignature(text) {
  let line = emErrorLine(text);
  line = line.replace(/(["']).*?\1/g, "\u2026").replace(/[A-Za-z]:[\\/][^\s]+/g, "<path>").replace(/(?:[\w.-]+\/)+[\w.-]+/g, "<path>").replace(/0x[0-9a-fA-F]+/g, "#").replace(/\b\d+\b/g, "#").replace(/\s+/g, " ").trim().slice(0, 180);
  return line;
}
function emFixSummary(before, after) {
  const A = String(before).split("\n");
  const B = String(after).split("\n");
  let i = 0;
  while (i < A.length && i < B.length && A[i] === B[i]) i++;
  let j = 0;
  while (j < A.length - i && j < B.length - i && A[A.length - 1 - j] === B[B.length - 1 - j]) j++;
  const oldPart = A.slice(i, A.length - j).slice(0, 6);
  const newPart = B.slice(i, B.length - j).slice(0, 6);
  if (!oldPart.length && !newPart.length)
    return "(the file was rewritten)";
  return oldPart.map((l) => "- " + l).concat(newPart.map((l) => "+ " + l)).join("\n");
}
function emStore() {
  try {
    return JSON.parse(localStorage.getItem(
      "ghostide-error-memory"
    ) || "{}");
  } catch (e) {
    return {};
  }
}
function emSave(store) {
  localStorage.setItem(
    "ghostide-error-memory",
    JSON.stringify(store)
  );
}
function emLookup(sig) {
  const store = emStore();
  return (store.entries || {})[sig] || null;
}
function emRecordError(errorText, file, beforeContent) {
  const sig = emSignature(errorText);
  if (!sig) return null;
  const store = emStore();
  store.pending = store.pending || {};
  const list = (store.pending[file] || []).filter(
    (p) => p.sig !== sig
  );
  list.push({
    sig,
    sample: emErrorLine(errorText),
    before: beforeContent,
    ts: Date.now()
  });
  store.pending[file] = list.slice(-3);
  emSave(store);
  return emLookup(sig);
}
function emRecordClean(file, afterContent) {
  const store = emStore();
  const pend = (store.pending || {})[file] || [];
  if (!pend.length) return;
  store.entries = store.entries || {};
  for (const p of pend) {
    if (p.before === afterContent) continue;
    const prev = store.entries[p.sig];
    store.entries[p.sig] = {
      sig: p.sig,
      sample: p.sample,
      file,
      fix: emFixSummary(p.before, afterContent),
      ts: Date.now(),
      count: (prev ? prev.count : 0) + 1
    };
  }
  const keys = Object.keys(store.entries);
  if (keys.length > 60) {
    keys.sort((a, b) => store.entries[a].ts - store.entries[b].ts);
    for (const k of keys.slice(0, keys.length - 60))
      delete store.entries[k];
  }
  store.pending[file] = [];
  emSave(store);
}
window.__ghostEM = {
  emSignature,
  emFixSummary,
  emRecordError,
  emRecordClean,
  emLookup
};
function renderEmPanel() {
  const store = emStore();
  const entries = Object.values(store.entries || {}).sort((a, b) => b.ts - a.ts);
  const box = $("emList");
  box.innerHTML = "";
  if (!entries.length) {
    box.innerHTML = '<div class="dim">Nothing remembered yet. When an error gets fixed by an edit and the file runs clean, the fix lands here.</div>';
    return;
  }
  for (const e of entries) {
    const row = document.createElement("div");
    row.className = "reviewRow";
    const head = document.createElement("span");
    head.textContent = e.sample + "  \xB7  first fixed in " + e.file + "  \xB7  " + new Date(e.ts).toLocaleDateString();
    const fix = document.createElement("div");
    fix.className = "revSnip";
    fix.textContent = e.fix;
    row.append(head, fix);
    box.appendChild(row);
  }
}
$("toolErrorMem").onclick = () => {
  hideTools();
  $("emPanel").classList.remove("hidden");
  renderEmPanel();
};
$("emClose").onclick = () => $("emPanel").classList.add("hidden");
$("emClear").onclick = () => {
  if (!confirm("Forget every remembered error and fix?"))
    return;
  localStorage.removeItem("ghostide-error-memory");
  renderEmPanel();
};
function emBannerFor(errorText, file, beforeContent) {
  const mem = emRecordError(errorText, file, beforeContent);
  if (!mem) return "";
  return "\u26A1 Seen before. Last time, this fixed it (in " + mem.file + "):\n" + mem.fix + "\n\n\u2014 this time \u2014\n";
}
function addCursorLine(v, dir) {
  const sel = v.state.selection;
  const main = sel.main;
  const line = v.state.doc.lineAt(main.head);
  const targetNo = line.number + dir;
  if (targetNo < 1 || targetNo > v.state.doc.lines)
    return false;
  const target = v.state.doc.line(targetNo);
  const col = Math.min(
    main.head - line.from,
    target.length
  );
  const pos = target.from + col;
  const ranges = sel.ranges.slice();
  if (!ranges.some((r) => r.head === pos)) {
    ranges.push(EditorSelection.cursor(pos));
  }
  v.dispatch({ selection: EditorSelection.create(
    ranges,
    ranges.length - 1
  ) });
  return true;
}
function selectAllOccurrences(v) {
  const sel = v.state.selection;
  const main = sel.main;
  let needle = v.state.sliceDoc(main.from, main.to);
  if (!needle) {
    const word = v.state.wordAt(main.head);
    if (!word) return false;
    needle = v.state.sliceDoc(word.from, word.to);
  }
  if (!needle) return false;
  const doc = v.state.doc.toString();
  const ranges = [];
  let idx = 0;
  while (ranges.length < 500) {
    const hit = doc.indexOf(needle, idx);
    if (hit < 0) break;
    ranges.push(EditorSelection.range(
      hit,
      hit + needle.length
    ));
    idx = hit + Math.max(1, needle.length);
  }
  if (!ranges.length) return false;
  v.dispatch({ selection: EditorSelection.create(
    ranges,
    0
  ) });
  return true;
}
function cursorsOnSelectedLines(v) {
  const sel = v.state.selection;
  const main = sel.main;
  const first = v.state.doc.lineAt(main.from);
  const last = v.state.doc.lineAt(main.to);
  if (last.number - first.number < 1) return false;
  const ranges = [];
  for (let n = first.number; n <= last.number; n++) {
    ranges.push(EditorSelection.cursor(
      v.state.doc.line(n).to
    ));
  }
  v.dispatch({ selection: EditorSelection.create(
    ranges,
    0
  ) });
  return true;
}
function macroApply(content, steps) {
  let text = String(content);
  const counts = [];
  for (const step of steps) {
    let n = 0;
    if (step.kind === "replace") {
      if (step.regex) {
        const re = new RegExp(step.find, "gm");
        text = text.replace(re, () => {
          n++;
          return step.replace;
        });
      } else {
        const parts = text.split(step.find);
        n = parts.length - 1;
        text = parts.join(step.replace);
      }
    } else if (step.kind === "trim") {
      const lines = text.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const t = lines[i].replace(/[ \t]+$/, "");
        if (t !== lines[i]) {
          lines[i] = t;
          n++;
        }
      }
      text = lines.join("\n");
    } else if (step.kind === "detab") {
      const width = step.width || 2;
      text = text.replace(/^\t+/gm, (m) => {
        n += m.length;
        return " ".repeat(m.length * width);
      });
    } else if (step.kind === "newline") {
      const fixed = text.replace(/\s*$/, "") + "\n";
      n = fixed === text ? 0 : 1;
      text = fixed;
    }
    counts.push(n);
  }
  return { content: text, counts };
}
window.__ghostMacro = macroApply;
function macroStore() {
  try {
    return JSON.parse(localStorage.getItem(
      "ghostide-macros"
    ) || "{}");
  } catch (e) {
    return {};
  }
}
function macroSaveAll(all) {
  localStorage.setItem(
    "ghostide-macros",
    JSON.stringify(all)
  );
}
var macroRecording = null;
function macroCapture(step) {
  if (!macroRecording) return;
  macroRecording.push(step);
  renderMacroPanel();
}
function macroStepLabel(step) {
  if (step.kind === "replace")
    return (step.regex ? "regex replace " : "replace ") + JSON.stringify(step.find) + " \u2192 " + JSON.stringify(step.replace);
  if (step.kind === "trim") return "trim trailing whitespace";
  if (step.kind === "detab")
    return "leading tabs \u2192 " + (step.width || 2) + " spaces";
  if (step.kind === "newline")
    return "ensure single final newline";
  return step.kind;
}
function renderMacroPanel() {
  $("macroRecordBtn").textContent = macroRecording ? "\u23F9 Stop & save" : "\u23FA Record";
  const all = macroStore();
  const sel = $("macroSelect");
  const cur = sel.value;
  sel.innerHTML = "";
  for (const name2 of Object.keys(all)) {
    const opt = document.createElement("option");
    opt.value = name2;
    opt.textContent = name2;
    sel.appendChild(opt);
  }
  if (cur && all[cur]) sel.value = cur;
  const name = sel.value;
  const steps = macroRecording || (name ? all[name] : []) || [];
  const box = $("macroSteps");
  box.innerHTML = "";
  if (macroRecording) {
    const note = document.createElement("div");
    note.className = "dim";
    note.textContent = "\u23FA Recording: " + steps.length + " step(s) so far. Project Find & Replace adds steps; or add steps below, then Stop & save.";
    box.appendChild(note);
  }
  steps.forEach((step, i) => {
    const row = document.createElement("div");
    row.className = "reviewRow";
    const label = document.createElement("span");
    label.textContent = i + 1 + ". " + macroStepLabel(step);
    const del = document.createElement("button");
    del.textContent = "\u2715";
    del.setAttribute(
      "aria-label",
      "Delete macro step " + (i + 1)
    );
    del.title = "Delete macro step " + (i + 1);
    del.onclick = () => {
      if (macroRecording) {
        macroRecording.splice(i, 1);
      } else if (name) {
        all[name].splice(i, 1);
        macroSaveAll(all);
      }
      renderMacroPanel();
    };
    row.append(label, del);
    box.appendChild(row);
  });
  if (!steps.length && !macroRecording) {
    box.innerHTML = '<div class="dim">No steps yet. Record some edits or add steps below.</div>';
  }
}
async function macroRunOnFiles(name, paths) {
  const all = macroStore();
  const steps = all[name];
  if (!steps || !steps.length) {
    alert("That macro has no steps.");
    return;
  }
  const log = [];
  let changed = 0;
  for (const path of paths) {
    try {
      const r = await fetch("/api/file?path=" + encodeURIComponent(path));
      const d = await r.json();
      if (typeof d.content !== "string") continue;
      const out = macroApply(d.content, steps);
      if (out.content !== d.content) {
        if (path === currentFile) {
          view.dispatch({ changes: {
            from: 0,
            to: view.state.doc.length,
            insert: out.content
          } });
        } else {
          await postJson(
            "/api/file",
            { path, content: out.content }
          );
        }
        changed++;
        log.push(path + " \u2713 (" + out.counts.reduce((a, b) => a + b, 0) + " edits)");
      } else {
        log.push(path + " \xB7 no change");
      }
    } catch (e) {
      log.push(path + " \u2717 " + e);
    }
  }
  $("macroLog").textContent = 'Macro "' + name + '": ' + changed + "/" + paths.length + " file(s) changed.\n" + log.join("\n");
  loadFiles();
}
$("toolMacros").onclick = () => {
  hideTools();
  $("macroPanel").classList.remove("hidden");
  renderMacroPanel();
};
$("macroClose").onclick = () => $("macroPanel").classList.add("hidden");
$("macroSelect").onchange = renderMacroPanel;
$("macroRecordBtn").onclick = () => {
  if (macroRecording) {
    const name = prompt(
      "Name this macro:",
      "cleanup"
    );
    if (name) {
      const all = macroStore();
      all[name] = macroRecording;
      macroSaveAll(all);
    }
    macroRecording = null;
  } else {
    macroRecording = [];
  }
  renderMacroPanel();
};
$("macroAddStep").onclick = () => {
  const kind = $("macroStepKind").value;
  let step = null;
  if (kind === "replace") {
    const find = $("macroFind").value;
    if (!find) {
      alert("A replace step needs Find text.");
      return;
    }
    step = {
      kind,
      find,
      replace: $("macroReplace").value,
      regex: $("macroRegex").checked
    };
  } else if (kind === "detab") {
    step = { kind, width: 2 };
  } else {
    step = { kind };
  }
  if (macroRecording) {
    macroRecording.push(step);
  } else {
    const name = $("macroSelect").value || prompt("Name the new macro:", "cleanup");
    if (!name) return;
    const all = macroStore();
    all[name] = all[name] || [];
    all[name].push(step);
    macroSaveAll(all);
  }
  renderMacroPanel();
};
$("macroDelete").onclick = () => {
  const name = $("macroSelect").value;
  if (!name) return;
  if (!confirm('Delete macro "' + name + '"?')) return;
  const all = macroStore();
  delete all[name];
  macroSaveAll(all);
  renderMacroPanel();
};
$("macroRun").onclick = async () => {
  const name = $("macroSelect").value;
  if (!name) {
    alert("Pick or record a macro first.");
    return;
  }
  const scope = $("macroScope").value;
  if (scope === "file") {
    if (!currentFile) {
      alert("Open a file first.");
      return;
    }
    macroRunOnFiles(name, [currentFile]);
    return;
  }
  const prefix = $("macroPrefix").value.trim();
  const r = await fetch("/api/files");
  const d = await r.json();
  const paths = d.files.filter((f) => f.type === "file" && (!prefix || f.path.startsWith(prefix)) && /\.(py|js|mjs|ts|tsx|jsx|md|txt|json|html|css|go|rs|java|c|h|cpp|sh|sql)$/i.test(f.path)).map((f) => f.path).slice(0, 200);
  if (!paths.length) {
    alert("No text files under that prefix.");
    return;
  }
  if (!confirm('Run macro "' + name + '" across ' + paths.length + " file(s)? This edits them on disk."))
    return;
  macroRunOnFiles(name, paths);
};
$("toolVerify").onclick = async () => {
  hideTools();
  $("runPane").classList.remove("hidden");
  $("runTitle").textContent = "Verifying project\u2026";
  $("runOut").textContent = "Running syntax checks, tests and the slice report\u2026";
  const d = await postJson("/api/verify/run", {});
  if (d.error) {
    $("runTitle").textContent = "Verify unavailable";
    $("runOut").textContent = d.error;
    return;
  }
  lastVerify = d;
  const probBox = $("runProblems");
  if (probBox) {
    probBox.textContent = "";
    for (const p of d.checks.problems || []) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = "\u26A0 " + p.path + ":" + (p.line || 1) + "  " + (p.message || "");
      row.onclick = async () => {
        await openFile(p.path);
        jumpToLine(p.line || 1);
      };
      probBox.appendChild(row);
    }
  }
  $("runTitle").textContent = "Verify: " + d.evidence.level + " \xB7 " + d.checks.checked + " checked, " + d.checks.problems.length + " problem(s) \xB7 tests " + d.tests.passed + "/" + d.tests.total + " passed";
  $("runOut").textContent = d.report;
  try {
    const key = "ghostide.verifyHistory";
    const hist = JSON.parse(localStorage.getItem(key) || "[]");
    hist.unshift({
      at: (/* @__PURE__ */ new Date()).toLocaleString(),
      level: d.evidence.level,
      checked: d.checks.checked,
      problems: d.checks.problems.length,
      tests: d.tests.passed + "/" + d.tests.total
    });
    localStorage.setItem(
      key,
      JSON.stringify(hist.slice(0, 12))
    );
    const lines = hist.slice(0, 12).map((h, i, a) => {
      const prev = a[i + 1];
      const trend = !prev ? "" : h.problems < prev.problems ? " \u25BC fewer problems" : h.problems > prev.problems ? " \u25B2 more problems" : " = same problems";
      return h.at + " - " + h.level + " - " + h.checked + " checked, " + h.problems + " problem(s), tests " + h.tests + trend;
    });
    $("runOut").textContent = d.report + "\n\nRecent verify runs on this device:\n" + lines.join("\n");
  } catch (e) {
  }
  loadFiles();
};
var TRIPANE_MIN_WIDTH = 1100;
var TP_WIDE_MIN = 900;
var TP_PANE_MIN = 150;
var TP_PANE_MAX = 560;
var TP_DEFAULT_FILES = 210;
var TP_DEFAULT_CHAT = 360;
var TP_CHROME_PX = 42;
var TP_STORE_KEY = "ghostide-tripane";
var TP_KEY_STEP = 10;
var TP_KEY_STEP_BIG = 40;
function tpModeFor(width) {
  const w = Number(width) || 0;
  return w >= TRIPANE_MIN_WIDTH ? "tripane" : w > TP_WIDE_MIN ? "wide" : "phone";
}
function tpOrientationClass(w, h) {
  return (Number(w) || 0) >= (Number(h) || 0) ? "land" : "port";
}
function tpDockMode(v) {
  return v === "overlay" ? "overlay" : "dock";
}
function tpClampWidth(w) {
  const n = Math.round(Number(w));
  if (!isFinite(n)) return null;
  return Math.max(
    TP_PANE_MIN,
    Math.min(TP_PANE_MAX, n)
  );
}
function tpNormPane(raw) {
  const p = {
    files: null,
    chat: null,
    treeOff: false,
    chatOff: false
  };
  if (!raw || typeof raw !== "object") return p;
  if (raw.files != null)
    p.files = tpClampWidth(raw.files);
  if (raw.chat != null)
    p.chat = tpClampWidth(raw.chat);
  p.treeOff = raw.treeOff === true;
  p.chatOff = raw.chatOff === true;
  return p;
}
function tpNormalizeState(raw) {
  let o = raw;
  if (typeof raw === "string") {
    try {
      o = JSON.parse(raw);
    } catch (e) {
      o = null;
    }
  }
  if (!o || typeof o !== "object") o = {};
  return {
    land: tpNormPane(o.land),
    port: tpNormPane(o.port)
  };
}
function tpEffWidth(which, pane) {
  const v = pane ? pane[which] : null;
  if (v != null) return v;
  return which === "files" ? TP_DEFAULT_FILES : TP_DEFAULT_CHAT;
}
function tpPlan(state, oclass, width, height, dock, hingeH) {
  const mode = tpModeFor(width);
  if (mode !== "tripane")
    return { mode, tripane: false, oclass };
  const pane = state[oclass] || tpNormPane(null);
  const overlay = tpDockMode(dock) === "overlay";
  const filesOcc = pane.treeOff || hingeH ? 0 : tpEffWidth("files", pane);
  const chatOcc = pane.chatOff || overlay ? 0 : tpEffWidth("chat", pane);
  return {
    mode,
    tripane: true,
    oclass,
    treeOff: pane.treeOff,
    chatOff: pane.chatOff,
    dock: overlay ? "overlay" : "dock",
    hingeH: !!hingeH,
    filesW: hingeH ? null : pane.files,
    chatW: overlay ? null : pane.chat,
    editorW: Math.max(0, (Number(width) || 0) - filesOcc - chatOcc - TP_CHROME_PX),
    ariaFiles: tpEffWidth("files", pane),
    ariaChat: tpEffWidth("chat", pane)
  };
}
function tpResizeKey(which, key, shiftKey, cur) {
  const step = shiftKey ? TP_KEY_STEP_BIG : TP_KEY_STEP;
  let w = null;
  if (key === "Home") w = TP_PANE_MIN;
  else if (key === "End") w = TP_PANE_MAX;
  else if (key === "ArrowRight")
    w = cur + (which === "files" ? step : -step);
  else if (key === "ArrowLeft")
    w = cur + (which === "files" ? -step : step);
  if (w == null) return null;
  return tpClampWidth(w);
}
function tpPosture(env) {
  const out = {
    available: false,
    segH: 0,
    segV: 0,
    folded: false,
    source: "none"
  };
  if (!env) return out;
  let mh = null, mv = null;
  try {
    mh = env.mq("(horizontal-viewport-segments: 2)");
  } catch (e) {
  }
  try {
    mv = env.mq("(vertical-viewport-segments: 2)");
  } catch (e) {
  }
  if (mh === true) out.segH = 2;
  if (mv === true) out.segV = 2;
  if (out.segH || out.segV) {
    out.available = true;
    out.source = "segments";
  }
  if (env.posture === "folded" || env.posture === "flat") {
    out.folded = env.posture === "folded";
    if (!out.available) {
      out.available = true;
      out.source = "posture";
    }
  }
  return out;
}
function createTriPane(env) {
  let state = tpNormalizeState(env.read());
  let lastMode = "phone", lastClass = "land";
  function save() {
    try {
      env.write(JSON.stringify(state));
    } catch (e) {
    }
  }
  function plan(width, height) {
    lastClass = tpOrientationClass(width, height);
    const post = tpPosture(env.postureEnv());
    const p = tpPlan(
      state,
      lastClass,
      width,
      height,
      env.dock(),
      post.segH === 2
    );
    p.posture = post;
    lastMode = p.mode;
    return p;
  }
  function pane() {
    return state[lastClass];
  }
  function togglePane(which) {
    const p = pane();
    if (which === "files") p.treeOff = !p.treeOff;
    else if (which === "chat") p.chatOff = !p.chatOff;
    else return null;
    save();
    return p;
  }
  function resizeTo(which, w) {
    const c = tpClampWidth(w);
    if (c == null) return null;
    pane()[which] = c;
    save();
    return c;
  }
  function keyResize(which, key, shiftKey) {
    const cur = tpEffWidth(which, pane());
    const w = tpResizeKey(which, key, shiftKey, cur);
    if (w == null) return null;
    return resizeTo(which, w);
  }
  return {
    plan,
    togglePane,
    resizeTo,
    keyResize,
    mode: () => lastMode,
    oclass: () => lastClass,
    state: () => state
  };
}
try {
  window.__ghostTriPane = {
    TRIPANE_MIN_WIDTH,
    TP_PANE_MIN,
    TP_PANE_MAX,
    TP_DEFAULT_FILES,
    TP_DEFAULT_CHAT,
    TP_STORE_KEY,
    tpModeFor,
    tpOrientationClass,
    tpDockMode,
    tpClampWidth,
    tpNormalizeState,
    tpEffWidth,
    tpPlan,
    tpResizeKey,
    tpPosture,
    createTriPane
  };
} catch (e) {
}
function applyBigScreen(on) {
  document.body.classList.toggle("bigscreen", on);
  try {
    localStorage.setItem(
      "ghostide-bigscreen",
      on ? "1" : "0"
    );
  } catch (e) {
  }
}
$("toolBigscreen").onclick = () => {
  hideTools();
  applyBigScreen(
    !document.body.classList.contains("bigscreen")
  );
};
$("toolKeys").onclick = () => {
  hideTools();
  $("keysPanel").classList.remove("hidden");
};
$("keysClose").onclick = () => $("keysPanel").classList.add("hidden");
function paneDrag(handle, target, side) {
  handle.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = target.getBoundingClientRect().width;
    const move = (ev) => {
      let w = side === "left" ? startW + (ev.clientX - startX) : startW - (ev.clientX - startX);
      w = Math.max(150, Math.min(560, w));
      target.style.width = w + "px";
      tpDragMoved(side, w);
    };
    const up = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      tpDragEnded(side);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
  });
}
paneDrag($("dragFiles"), $("files"), "left");
paneDrag($("dragChat"), $("chat"), "right");
(function restorePanes() {
  try {
    const p = JSON.parse(
      localStorage.getItem("ghostide-panes") || "{}"
    );
    if (window.innerWidth > 900) {
      if (p.files) $("files").style.width = p.files;
      if (p.chat) $("chat").style.width = p.chat;
    }
    const bs = localStorage.getItem("ghostide-bigscreen");
    if (bs === "1") document.body.classList.add("bigscreen");
    else if (bs === null && window.innerWidth >= 1280)
      document.body.classList.add("bigscreen");
  } catch (e) {
  }
})();
window.addEventListener("resize", () => {
  if (window.innerWidth <= 900) {
    $("files").style.width = "";
    $("chat").style.width = "";
  }
});
var tpCtrl = null;
function tpLegacyWidths() {
  try {
    const p = JSON.parse(
      localStorage.getItem("ghostide-panes") || "{}"
    );
    if (window.innerWidth > 900) {
      if (p.files) $("files").style.width = p.files;
      if (p.chat) $("chat").style.width = p.chat;
    }
  } catch (e) {
  }
}
function tpApplyPlan(p) {
  const b = document.body;
  if (!p.tripane) {
    if (b.classList.contains("tripane")) {
      b.classList.remove(
        "tripane",
        "tree-off",
        "chat-off",
        "chat-overlay",
        "tp-hinge-h"
      );
      $("files").style.width = "";
      $("chat").style.width = "";
      if (p.mode === "wide") tpLegacyWidths();
    }
    return;
  }
  const entering = !b.classList.contains("tripane");
  if (entering) {
    $("files").style.width = "";
    $("chat").style.width = "";
  }
  b.classList.add("tripane");
  b.classList.toggle("tree-off", p.treeOff);
  b.classList.toggle("chat-off", p.chatOff);
  b.classList.toggle(
    "chat-overlay",
    p.dock === "overlay"
  );
  b.classList.toggle("tp-hinge-h", !!p.hingeH);
  if (p.hingeH) $("files").style.width = "";
  else if (p.filesW != null)
    $("files").style.width = p.filesW + "px";
  if (p.dock === "overlay")
    $("chat").style.width = "";
  else if (p.chatW != null)
    $("chat").style.width = p.chatW + "px";
  $("dragFiles").setAttribute(
    "aria-valuenow",
    String(p.ariaFiles)
  );
  $("dragChat").setAttribute(
    "aria-valuenow",
    String(p.ariaChat)
  );
}
function tpRefresh() {
  if (!tpCtrl) return;
  tpApplyPlan(tpCtrl.plan(
    window.innerWidth,
    window.innerHeight
  ));
}
function tpDragMoved(side, w) {
  const h = side === "left" ? $("dragFiles") : $("dragChat");
  if (h) h.setAttribute(
    "aria-valuenow",
    String(Math.round(w))
  );
}
function tpDragEnded(side) {
  if (tpCtrl && tpCtrl.mode() === "tripane") {
    const el = side === "left" ? $("files") : $("chat");
    tpCtrl.resizeTo(side === "left" ? "files" : "chat", parseFloat(el.style.width));
    tpRefresh();
    return;
  }
  try {
    localStorage.setItem(
      "ghostide-panes",
      JSON.stringify({
        files: $("files").style.width || "",
        chat: $("chat").style.width || ""
      })
    );
  } catch (err) {
  }
}
try {
  tpCtrl = createTriPane({
    read() {
      try {
        return localStorage.getItem(TP_STORE_KEY);
      } catch (e) {
        return null;
      }
    },
    write(s) {
      try {
        localStorage.setItem(TP_STORE_KEY, s);
      } catch (e) {
      }
    },
    dock() {
      return tpDockMode(settings.chatDock);
    },
    postureEnv() {
      return {
        mq(q) {
          try {
            return window.matchMedia(q).matches;
          } catch (e) {
            return null;
          }
        },
        posture: typeof navigator !== "undefined" && navigator.devicePosture ? navigator.devicePosture.type : void 0
      };
    }
  });
} catch (e) {
  tpCtrl = null;
}
if (tpCtrl) {
  const tpToggle = (which) => () => {
    tpCtrl.togglePane(which);
    tpRefresh();
  };
  $("treeCollapseBtn").onclick = tpToggle("files");
  $("treeRail").onclick = tpToggle("files");
  $("chatCollapseBtn").onclick = tpToggle("chat");
  $("chatRail").onclick = tpToggle("chat");
  for (const [id, which] of [
    ["dragFiles", "files"],
    ["dragChat", "chat"]
  ]) {
    $(id).addEventListener("keydown", (e) => {
      if (tpCtrl.mode() === "tripane") {
        const w2 = tpCtrl.keyResize(
          which,
          e.key,
          e.shiftKey
        );
        if (w2 != null) {
          e.preventDefault();
          tpRefresh();
        }
        return;
      }
      if (window.innerWidth <= 900) return;
      const el = which === "files" ? $("files") : $("chat");
      const cur = Math.round(
        el.getBoundingClientRect().width
      );
      const w = tpResizeKey(
        which,
        e.key,
        e.shiftKey,
        cur
      );
      if (w == null) return;
      e.preventDefault();
      el.style.width = w + "px";
      $(id).setAttribute("aria-valuenow", String(w));
      tpDragEnded(which === "files" ? "left" : "right");
    });
  }
  $("setChatDock").value = tpDockMode(settings.chatDock);
  $("setChatDock").onchange = (e) => {
    settings.chatDock = e.target.value;
    saveSettings();
    tpRefresh();
  };
  window.addEventListener("resize", tpRefresh);
  if (typeof navigator !== "undefined" && navigator.devicePosture && navigator.devicePosture.addEventListener)
    navigator.devicePosture.addEventListener(
      "change",
      tpRefresh
    );
  tpRefresh();
}
var uxViewportPrevH = null;
var physKbdSeen = false;
function uxKeepCursorVisible() {
  try {
    if (!view || !view.hasFocus) return;
    view.dispatch({
      selection: { anchor: view.state.selection.main.head },
      scrollIntoView: true
    });
  } catch (e) {
  }
}
function uxKeepComposerVisible() {
  try {
    const ta = $("chatText");
    if (!ta || document.activeElement !== ta) return;
    ta.scrollIntoView({ block: "nearest" });
  } catch (e) {
  }
}
function uxOnViewportResize() {
  const vv = window.visualViewport;
  const h = vv ? vv.height : window.innerHeight;
  const opened = uxKbdScrollAction(
    uxViewportPrevH,
    h,
    physKbdSeen
  );
  uxViewportPrevH = h;
  if (!opened) return;
  if (!uxIsPhoneWidth(window.innerWidth)) return;
  uxKeepCursorVisible();
  uxKeepComposerVisible();
}
if (window.visualViewport)
  window.visualViewport.addEventListener(
    "resize",
    uxOnViewportResize
  );
window.addEventListener("resize", uxOnViewportResize);
var kbSeen = false;
document.addEventListener("keydown", (e) => {
  if (kbSeen) return;
  if (!(e.ctrlKey || e.metaKey || e.altKey)) return;
  kbSeen = true;
  try {
    if (window.matchMedia("(pointer: fine)").matches || window.innerWidth >= 900)
      $("kbChip").classList.remove("hidden");
  } catch (err) {
  }
});
$("kbChip").onclick = () => {
  $("kbChip").classList.add("hidden");
  $("keysPanel").classList.remove("hidden");
};
function kbdNotePhysKey(e) {
  if (physKbdSeen) return;
  if (e.ctrlKey || e.metaKey || e.altKey || /^F\d{1,2}$/.test(e.key || "") || e.key === "Tab")
    physKbdSeen = true;
}
function kbdStepTab(dir) {
  if (tabOrder.length < 2) return;
  let i = tabOrder.indexOf(currentFile);
  if (i < 0) i = dir > 0 ? -1 : 0;
  const p = tabOrder[(i + dir + tabOrder.length) % tabOrder.length];
  if (!p) return;
  if (p === splitFile) {
    if (splitView) splitView.focus();
    return;
  }
  stashTab();
  activateTab(p);
}
var KBD_ACTIONS = {
  runFile() {
    $("runBtn").click();
  },
  runTests() {
    $("toolTests").click();
  },
  findProject() {
    $("findBtn").click();
  },
  terminalToggle() {
    if ($("termPane").classList.contains("hidden"))
      openTermPane("shell");
    else $("termClose").click();
  },
  filesToggle() {
    if (tpCtrl && tpCtrl.mode() === "tripane") {
      tpCtrl.togglePane("files");
      tpRefresh();
      return;
    }
    $("viewFiles").click();
  },
  gitToggle() {
    $("viewGit").click();
  },
  chatToggle() {
    if (tpCtrl && tpCtrl.mode() === "tripane") {
      tpCtrl.togglePane("chat");
      tpRefresh();
      return;
    }
    $("viewChat").click();
  },
  formatDoc() {
    formatCurrentFile();
  },
  closeTab() {
    if (currentFile) closeTab(currentFile);
  },
  reopenTab() {
    const p = closedStack.pop();
    if (p) openFile(p);
  },
  nextTab() {
    kbdStepTab(1);
  },
  prevTab() {
    kbdStepTab(-1);
  },
  tabByIndex(n) {
    const p = tabOrder[n];
    if (!p || p === currentFile) return;
    if (p === splitFile) {
      if (splitView) splitView.focus();
      return;
    }
    stashTab();
    activateTab(p);
  },
  focusCycle() {
    if (view.hasFocus) {
      $("chatText").focus();
      return;
    }
    if (document.activeElement === $("chatText")) {
      if (!$("termPane").classList.contains("hidden")) {
        $("termCmd").focus();
        return;
      }
      view.focus();
      return;
    }
    view.focus();
  }
};
document.addEventListener("keydown", (e) => {
  kbdNotePhysKey(e);
  if (e.defaultPrevented) return;
  const t = e.target;
  const inEditor = !!(t && t.closest && t.closest(".cm-editor"));
  const editable = !inEditor && !!(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable));
  const kind = kbdTargetKind({ inEditor, editable });
  for (const en of KEYMAP) {
    if (!en.match) continue;
    if (!kbdEntryApplies(en, kind)) continue;
    if (!kbdMatch(en.match, kbdEventFacts(e))) continue;
    if (en.id === "closeTab" && !kbdCloseTabAllowed(kind))
      continue;
    e.preventDefault();
    const a = KBD_ACTIONS[en.action];
    if (a) a(en.match.digit ? Number(e.key) - 1 : void 0);
    break;
  }
});
function renderKeysPanel() {
  const tb = $("keysRows");
  if (!tb) return;
  while (tb.firstChild) tb.removeChild(tb.firstChild);
  for (const r of keysRows()) {
    const tr = document.createElement("tr");
    const a = document.createElement("td");
    a.textContent = r.keys;
    const b = document.createElement("td");
    b.textContent = r.what;
    tr.appendChild(a);
    tr.appendChild(b);
    tb.appendChild(tr);
  }
}
renderKeysPanel();
var ctxReturnFocus = null;
function closeCtxMenu() {
  const m = $("ctxMenu");
  if (!m || m.classList.contains("hidden")) return;
  m.classList.add("hidden");
  if (ctxReturnFocus && ctxReturnFocus.focus) {
    try {
      ctxReturnFocus.focus();
    } catch (e) {
    }
  }
  ctxReturnFocus = null;
}
function openCtxMenu(kind, ctx, x, y) {
  const m = $("ctxMenu");
  if (!m) return;
  while (m.firstChild) m.removeChild(m.firstChild);
  for (const it of ctxMenuModel(kind, ctx)) {
    if (it.sep) {
      const s = document.createElement("div");
      s.className = "ctxSep";
      m.appendChild(s);
      continue;
    }
    const b = document.createElement("button");
    b.textContent = it.label;
    b.setAttribute("role", "menuitem");
    if (it.disabled) b.disabled = true;
    b.onclick = () => {
      closeCtxMenu();
      ctxRunAction(kind, it.id, ctx);
    };
    m.appendChild(b);
  }
  ctxReturnFocus = document.activeElement;
  m.classList.remove("hidden");
  const r = m.getBoundingClientRect();
  const pos = ctxMenuPos(
    x,
    y,
    r.width,
    r.height,
    window.innerWidth,
    window.innerHeight
  );
  m.style.left = pos.left + "px";
  m.style.top = pos.top + "px";
  const first = m.querySelector(
    "button:not([disabled])"
  );
  if (first) first.focus();
}
function ctxRunAction(kind, id, ctx) {
  if (kind === "tab") {
    if (id === "close") closeTab(ctx.path);
    else if (id === "closeOthers") {
      for (const p of othersOf(
        tabOrder.slice(),
        ctx.path
      )) closeTab(p);
      renderTabs();
    } else if (id === "closeAll") {
      for (const p of tabOrder.slice()) closeTab(p);
      renderTabs();
    }
    return;
  }
  if (kind === "editor") {
    const v = splitView && splitView.hasFocus ? splitView : view;
    if (id === "cut") document.execCommand("cut");
    else if (id === "copy") document.execCommand("copy");
    else if (id === "paste") {
      if (!document.execCommand("paste") && navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then((txt) => {
          if (!txt) return;
          const sel = v.state.selection.main;
          v.dispatch({ changes: {
            from: sel.from,
            to: sel.to,
            insert: txt
          } });
          v.focus();
        }).catch(() => {
        });
      }
    } else if (id === "selectAll")
      v.dispatch({ selection: {
        anchor: 0,
        head: v.state.doc.length
      } });
    else if (id === "aiExplain") $("aiExplain").click();
    else if (id === "aiFix") $("aiFix").click();
    else if (id === "inlineAi") startInlineAi();
  }
}
document.addEventListener("click", (e) => {
  const m = $("ctxMenu");
  if (m && !m.classList.contains("hidden") && !m.contains(e.target)) closeCtxMenu();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeCtxMenu();
});
function attachEditorCtxMenu(v) {
  if (!v || !v.dom) return;
  v.dom.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const sel = v.state.selection.main;
    openCtxMenu(
      "editor",
      { hasSel: !sel.empty },
      e.clientX,
      e.clientY
    );
  });
}
attachEditorCtxMenu(view);
function stateCollect(storage) {
  const entries = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith("ghostide-"))
      entries[k] = storage.getItem(k);
  }
  return {
    app: "ghostide",
    kind: "app-state",
    version: 1,
    exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
    entries
  };
}
function stateValidate(obj) {
  if (!obj || typeof obj !== "object")
    return "not a state file (no JSON object)";
  if (obj.app !== "ghostide" || obj.kind !== "app-state")
    return "not a GhostIDE app-state file";
  if (!obj.entries || typeof obj.entries !== "object")
    return "state file has no entries";
  const keys = Object.keys(obj.entries);
  if (!keys.length) return "state file is empty";
  for (const k of keys) {
    if (!k.startsWith("ghostide-"))
      return "entry key outside the app namespace: " + k;
    if (typeof obj.entries[k] !== "string")
      return "entry is not a string: " + k;
  }
  return null;
}
function stateApply(storage, obj) {
  let n = 0;
  for (const k of Object.keys(obj.entries)) {
    storage.setItem(k, obj.entries[k]);
    n++;
  }
  return n;
}
try {
  window.__ghostState = {
    stateCollect,
    stateValidate,
    stateApply
  };
} catch (e) {
}
$("toolStateExport").onclick = async () => {
  hideTools();
  const data = stateCollect(localStorage);
  const text = JSON.stringify(data, null, 1);
  const r = await postJson("/api/file", {
    path: "ghostide-state.json",
    content: text
  });
  $("runPane").classList.remove("hidden");
  if (r.error) {
    $("runTitle").textContent = "Export failed";
    $("runOut").textContent = r.error;
    return;
  }
  const n = Object.keys(data.entries).length;
  $("runTitle").textContent = "App state exported";
  $("runOut").textContent = "Wrote ghostide-state.json (" + n + " entries, " + text.length + " bytes) to the workspace root.\nCarry it to the new device, put it in that workspace, then Tools -> Import app state. It restores settings, snippets, bookmarks, breakpoints, macros, error memory, API history, pairing and layout.";
  loadFiles();
};
$("toolStateImport").onclick = async () => {
  hideTools();
  const d = await getJson("/api/file?path=" + encodeURIComponent("ghostide-state.json"));
  $("runPane").classList.remove("hidden");
  if (d.error) {
    $("runTitle").textContent = "No state file found";
    $("runOut").textContent = "Put ghostide-state.json in this workspace first (export it from the old device). " + d.error;
    return;
  }
  let obj;
  try {
    obj = JSON.parse(d.content);
  } catch (e) {
    $("runTitle").textContent = "State file unreadable";
    $("runOut").textContent = "ghostide-state.json is not JSON.";
    return;
  }
  const bad = stateValidate(obj);
  if (bad) {
    $("runTitle").textContent = "Import refused";
    $("runOut").textContent = bad;
    return;
  }
  const n = Object.keys(obj.entries).length;
  if (!confirm("Restore " + n + " app-state entries from " + (obj.exportedAt || "an unknown date") + "? This replaces those settings on this device, then the app reloads."))
    return;
  const applied = stateApply(localStorage, obj);
  $("runTitle").textContent = "State restored";
  $("runOut").textContent = applied + " entries restored. Reloading\u2026";
  setTimeout(() => location.reload(), 700);
};
var PING_MIN_MS = 2e4;
function pingWorthIt(startedAt, now, enabled) {
  return !!enabled && typeof startedAt === "number" && now - startedAt >= PING_MIN_MS;
}
try {
  window.__ghostPing = { pingWorthIt, PING_MIN_MS };
} catch (e) {
}
var MS_DESKTOP_CTX = 8192;
function msEstTokens(text) {
  if (!text) return 0;
  return Math.ceil(String(text).length / 4);
}
function msModelLabel(m) {
  return String(m && (m.label || m.name) || "model");
}
function msNormalizeListing(raw, source) {
  const out = {
    source: source || "",
    activeId: "",
    ctxTokens: 0,
    models: []
  };
  if (!raw || typeof raw !== "object") return out;
  const phone = Array.isArray(raw.models) && (source === "phone" || "activeId" in raw);
  out.ctxTokens = Number(raw.ctxTokens) || (phone ? 4096 : MS_DESKTOP_CTX);
  out.activeId = phone ? String(raw.activeId || "") : String(raw.active && raw.active.id || "");
  for (const m of raw.models || []) {
    if (!m || typeof m !== "object") continue;
    if (!phone && m.role && m.role !== "chat") continue;
    const id = String(m.id || "");
    if (!id) continue;
    out.models.push({
      id,
      label: msModelLabel(m),
      bytes: Number(m.bytes) || 0,
      installed: !!m.installed,
      active: phone ? !!m.active : id === out.activeId,
      ctxTokens: Number(m.ctxTokens) || out.ctxTokens
    });
  }
  if (!out.activeId) {
    const a = out.models.find((m) => m.active);
    if (a) out.activeId = a.id;
  }
  for (const m of out.models)
    m.active = m.id === out.activeId;
  return out;
}
function msSwitchDecision(o) {
  o = o || {};
  if (o.switching) return { ok: false, reason: "busy" };
  if (o.agentRunning) return { ok: false, reason: "agent" };
  if (o.chatBusy) return { ok: false, reason: "stream" };
  if (!o.installed) return { ok: false, reason: "not-installed" };
  if (o.sameAsActive) return { ok: false, reason: "same" };
  return { ok: true, reason: "" };
}
function msRefusalText(reason, label) {
  if (reason === "agent")
    return "Model switch refused: an agent run is active. The model is never swapped under a running agent - switch when the run finishes. Nothing was changed.";
  if (reason === "stream")
    return "Model switch refused: a reply is still streaming. Stop it or let it finish, then switch. Nothing was changed.";
  if (reason === "busy")
    return "A model switch is already in progress.";
  if (reason === "not-installed")
    return (label || "That model") + " is not installed, so there is nothing to switch to.";
  if (reason === "same")
    return (label || "That model") + " is already the active model.";
  return "Model switch refused. Nothing was changed.";
}
function msFitHistory(msgs, opts) {
  const o = opts || {};
  const ctx = Number(o.ctxTokens) || 0;
  const list = Array.isArray(msgs) ? msgs : [];
  if (!ctx) return {
    kept: list.slice(),
    trimmed: false,
    dropped: 0,
    usedTokens: 0
  };
  const budget = Math.max(0, ctx - (Number(o.systemTokens) || 0) - (Number(o.reserveTokens) || 0));
  const keptRev = [];
  let used = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const t = msEstTokens(list[i] && list[i].content);
    if (keptRev.length && used + t > budget) break;
    keptRev.push(list[i]);
    used += t;
  }
  keptRev.reverse();
  return {
    kept: keptRev,
    trimmed: keptRev.length < list.length,
    dropped: list.length - keptRev.length,
    usedTokens: used
  };
}
function msHistoryForModel(history3, turns, opts) {
  const convo = (Array.isArray(history3) ? history3 : []).filter((m) => m && (m.role === "user" || m.role === "assistant"));
  const t = parseInt(turns, 10);
  const win = !t || t <= 0 ? convo : convo.slice(-t * 2);
  return msFitHistory(win, opts);
}
function msTrimNoteNeeded(history3, fromCtx, toCtx, systemTokens, reserveTokens) {
  if (!fromCtx || !toCtx || toCtx >= fromCtx)
    return false;
  const convo = (Array.isArray(history3) ? history3 : []).filter((m) => m && (m.role === "user" || m.role === "assistant"));
  const a = msFitHistory(
    convo,
    { ctxTokens: fromCtx, systemTokens, reserveTokens }
  );
  const b = msFitHistory(
    convo,
    { ctxTokens: toCtx, systemTokens, reserveTokens }
  );
  return b.kept.length < a.kept.length;
}
function msDividerText(fromLabel, toLabel, trimmed) {
  let s = "\u{1F500} Switched to " + toLabel;
  if (fromLabel && fromLabel !== toLabel)
    s += " (from " + fromLabel + ")";
  if (trimmed)
    s += " \xB7 context trimmed to fit " + toLabel + "'s window";
  return s;
}
function msCreateSwitcher(env) {
  const state = {
    models: [],
    activeId: "",
    source: "",
    switching: false
  };
  function activeModel() {
    return state.models.find(
      (m) => m.id === state.activeId
    ) || null;
  }
  async function refresh() {
    const listing = await env.fetchListing();
    state.models = listing.models || [];
    state.activeId = listing.activeId || "";
    state.source = listing.source || "";
    return listing;
  }
  async function switchTo(id) {
    const target = state.models.find(
      (m) => m.id === id
    ) || null;
    const decision = msSwitchDecision({
      switching: state.switching,
      agentRunning: !!env.isAgentRunning(),
      chatBusy: !!env.isChatBusy(),
      installed: !!(target && target.installed),
      sameAsActive: !!target && target.id === state.activeId
    });
    if (!decision.ok)
      return {
        ok: false,
        reason: decision.reason,
        text: msRefusalText(
          decision.reason,
          target ? target.label : ""
        )
      };
    const from = activeModel();
    state.switching = true;
    env.setLock(true);
    let res;
    try {
      res = await env.postSwitch(id);
    } catch (e) {
      res = {
        ok: false,
        error: String(e),
        restored: true
      };
    }
    state.switching = false;
    env.setLock(false);
    if (res && res.ok) {
      state.activeId = String(res.activeId || id);
      for (const m of state.models)
        m.active = m.id === state.activeId;
      const now = activeModel();
      const trimmed = msTrimNoteNeeded(
        env.getHistory(),
        from ? from.ctxTokens : 0,
        now ? now.ctxTokens : 0,
        env.systemAllowance(),
        env.reserveTokens()
      );
      env.pushDivider(msDividerText(
        from ? from.label : "",
        now ? now.label : msModelLabel(target),
        trimmed
      ));
      return {
        ok: true,
        trimmed,
        activeId: state.activeId
      };
    }
    if (res && res.activeId) {
      state.activeId = String(res.activeId);
      for (const m of state.models)
        m.active = m.id === state.activeId;
    }
    return {
      ok: false,
      reason: "load-failed",
      restored: !!(res && res.restored),
      error: res && res.error || "load failed",
      activeId: state.activeId
    };
  }
  return { state, activeModel, refresh, switchTo };
}
try {
  window.__ghostModelSwitch = {
    MS_DESKTOP_CTX,
    msEstTokens,
    msNormalizeListing,
    msSwitchDecision,
    msRefusalText,
    msFitHistory,
    msHistoryForModel,
    msTrimNoteNeeded,
    msDividerText,
    msCreateSwitcher
  };
} catch (e) {
}
var ALERT_KINDS = ["agent", "plan", "tests"];
function alertCleanName(s) {
  return String(s == null ? "" : s).replace(/\s+/g, " ").trim();
}
function completionNameFor(taskTitle, wsPath) {
  const t = alertCleanName(taskTitle);
  if (t) return t;
  const parts = String(wsPath || "").split("/").filter((x) => x.length);
  const base = parts.length ? alertCleanName(parts[parts.length - 1]) : "";
  return base || "Agent task";
}
function completionPayload(kind, name, ok) {
  return {
    kind: ALERT_KINDS.indexOf(kind) >= 0 ? kind : "agent",
    name: completionNameFor(name, ""),
    ok: !!ok
  };
}
function completionWords(kind, name, ok) {
  const what = kind === "plan" ? "Plan run" : kind === "tests" ? "Fix-my-tests run" : kind === "models" ? "Model download" : "Agent run";
  const nm = completionNameFor(name, "");
  return {
    title: what + (ok ? " finished" : " failed"),
    body: nm + (ok ? " finished. Open GhostIDE to see the result." : " did not finish. Open GhostIDE to see what happened.")
  };
}
function notifyRunDecision(o) {
  if (!o || !o.enabled) return "off";
  if (!o.worthIt) return "short";
  return o.hasBridge ? "alert" : "legacy";
}
function completionAlertCall(native, payload) {
  if (!native || !native.completionAlert)
    return "no-bridge";
  try {
    return String(native.completionAlert(
      payload.kind,
      payload.name,
      payload.ok
    ) || "");
  } catch (e) {
    return "error";
  }
}
try {
  window.__ghostAlerts = {
    ALERT_KINDS,
    completionNameFor,
    completionPayload,
    completionWords,
    notifyRunDecision,
    completionAlertCall
  };
} catch (e) {
}
var A11Y_PROGRESS_MIN_MS = 5e3;
var A11Y_PANELS = [
  "settingsPanel",
  "toolsPanel",
  "findPanel",
  "diffPanel",
  "conflictPanel",
  "keysPanel",
  "quickPanel",
  "todoPanel",
  "snipPanel",
  "previewPanel",
  "tasksPanel",
  "supervisionPanel",
  "pluginPanel"
];
var A11Y_ROW_CLASSES = [
  "findRow",
  "todoRow",
  "taskRow",
  "snipRow",
  "ctxRow",
  "ctxTile",
  "assetCard"
];
var A11Y_FOCUSABLE_SEL = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
function a11yKeyActivates(key) {
  return key === "Enter" || key === " " || key === "Spacebar";
}
function a11yRowTarget(f) {
  if (!f || f.rowified) return false;
  const tag = String(f.tag || "").toLowerCase();
  if (tag === "button" || tag === "a" || tag === "input" || tag === "select" || tag === "textarea") return false;
  if (!f.hasClick) return false;
  const classes = f.classes || [];
  for (const c of A11Y_ROW_CLASSES)
    if (classes.indexOf(c) >= 0) return true;
  if (f.inTree && (classes.indexOf("file") >= 0 || classes.indexOf("dir") >= 0)) return true;
  return false;
}
function a11yLuminance(hex) {
  const c = String(hex).replace("#", "");
  const v = [0, 2, 4].map((i) => parseInt(c.substr(i, 2), 16) / 255).map((x) => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
function a11yContrastRatio(fg, bg) {
  const l1 = a11yLuminance(fg);
  const l2 = a11yLuminance(bg);
  const hi = Math.max(l1, l2), lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}
function createA11yAnnouncer(env) {
  let lastAt = -Infinity, lastText = "";
  return {
    announce(text) {
      if (text) env.say(String(text));
    },
    alert(text) {
      if (text) env.sayAlert(String(text));
    },
    progress(text) {
      if (!text) return false;
      const t = String(text);
      if (t === lastText) return false;
      const now = env.now();
      if (now - lastAt < A11Y_PROGRESS_MIN_MS)
        return false;
      lastAt = now;
      lastText = t;
      env.say(t);
      return true;
    }
  };
}
function createA11yFocusKeeper(env) {
  const stack = [];
  return {
    opened(panel) {
      if (stack.some((s) => s.panel === panel))
        return null;
      const opener = env.active();
      stack.push({ panel, opener });
      const f = env.focusables(panel);
      const target = f.length ? f[0] : panel;
      env.focus(target);
      return target;
    },
    closed(panel) {
      const i = stack.findIndex(
        (s) => s.panel === panel
      );
      if (i < 0) return null;
      const entry = stack.splice(i, 1)[0];
      if (entry.opener) env.focus(entry.opener);
      return entry.opener || null;
    },
    top() {
      return stack.length ? stack[stack.length - 1].panel : null;
    },
    depth() {
      return stack.length;
    },
    trapTab(panel, shiftKey) {
      const f = env.focusables(panel);
      if (!f.length) return { action: "none" };
      const a = env.active();
      if (!env.contains(panel, a))
        return { action: "focus", el: f[0] };
      if (!shiftKey && a === f[f.length - 1])
        return { action: "focus", el: f[0] };
      if (shiftKey && a === f[0])
        return { action: "focus", el: f[f.length - 1] };
      return { action: "pass" };
    }
  };
}
try {
  window.__ghostA11y = {
    A11Y_PANELS,
    A11Y_ROW_CLASSES,
    A11Y_FOCUSABLE_SEL,
    A11Y_PROGRESS_MIN_MS,
    a11yKeyActivates,
    a11yRowTarget,
    a11yLuminance,
    a11yContrastRatio,
    createA11yAnnouncer,
    createA11yFocusKeeper
  };
} catch (e) {
}
var a11yAnnouncer = createA11yAnnouncer({
  say: (t) => {
    const el = $("a11yLive");
    if (el) {
      el.textContent = "";
      el.textContent = t;
    }
  },
  sayAlert: (t) => {
    const el = $("a11yAlert");
    if (el) {
      el.textContent = "";
      el.textContent = t;
    }
  },
  now: () => Date.now()
});
function a11yAnnounce(text) {
  try {
    a11yAnnouncer.announce(text);
  } catch (e) {
  }
}
function a11yProgress(text) {
  try {
    a11yAnnouncer.progress(text);
  } catch (e) {
  }
}
var a11yKeeper = createA11yFocusKeeper({
  focusables: (panel) => Array.from(
    panel.querySelectorAll(A11Y_FOCUSABLE_SEL)
  ).filter((el) => !el.disabled && el.getClientRects().length > 0),
  focus: (el) => {
    try {
      el.focus();
    } catch (e) {
    }
  },
  active: () => document.activeElement,
  contains: (panel, el) => !!el && panel.contains(el)
});
try {
  const a11yObs = new MutationObserver((muts) => {
    for (const m of muts) {
      const el = m.target;
      if (A11Y_PANELS.indexOf(el.id) < 0) continue;
      const hidden = el.classList.contains("hidden");
      if (!hidden && !el.__a11yOpen) {
        el.__a11yOpen = true;
        a11yKeeper.opened(el);
      } else if (hidden && el.__a11yOpen) {
        el.__a11yOpen = false;
        a11yKeeper.closed(el);
      }
    }
  });
  for (const id of A11Y_PANELS) {
    const el = $(id);
    if (el) a11yObs.observe(
      el,
      { attributes: true, attributeFilter: ["class"] }
    );
  }
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Tab" && e.key !== "Escape") return;
    const top = a11yKeeper.top();
    if (!top) return;
    if (!top.contains(e.target)) return;
    if (e.key === "Escape") {
      e.preventDefault();
      top.classList.add("hidden");
      return;
    }
    const r = a11yKeeper.trapTab(top, e.shiftKey);
    if (r.action === "focus") {
      e.preventDefault();
      try {
        r.el.focus();
      } catch (err) {
      }
    }
  }, true);
} catch (e) {
}
function a11yRowify(el) {
  try {
    const facts = {
      tag: el.tagName,
      classes: Array.from(el.classList || []),
      hasClick: typeof el.onclick === "function",
      inTree: !!el.closest("#fileTree"),
      rowified: !!el.__a11yRow
    };
    if (!a11yRowTarget(facts)) return;
    el.__a11yRow = true;
    el.setAttribute("tabindex", "0");
    el.setAttribute("role", "button");
  } catch (e) {
  }
}
try {
  const a11yRowSel = A11Y_ROW_CLASSES.map((c) => "." + c).join(", ") + ", #fileTree .file, #fileTree .dir";
  const a11yRowObs = new MutationObserver((muts) => {
    for (const m of muts)
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.matches && n.matches(a11yRowSel))
          a11yRowify(n);
        if (n.querySelectorAll)
          n.querySelectorAll(a11yRowSel).forEach(a11yRowify);
      }
  });
  a11yRowObs.observe(
    document.body,
    { childList: true, subtree: true }
  );
  document.querySelectorAll(a11yRowSel).forEach(a11yRowify);
  document.addEventListener("keydown", (e) => {
    if (!a11yKeyActivates(e.key)) return;
    const t = e.target;
    if (t && t.__a11yRow) {
      e.preventDefault();
      t.click();
    }
  });
} catch (e) {
}
function notifyEnabled() {
  try {
    return localStorage.getItem("ghostide-notify") !== "0";
  } catch (e) {
    return true;
  }
}
function flashTitle(text) {
  const old = document.title;
  document.title = "\u2713 " + text;
  const clear = () => {
    document.title = old;
    window.removeEventListener("focus", clear);
    document.removeEventListener("visibilitychange", clear);
  };
  window.addEventListener("focus", clear);
  document.addEventListener("visibilitychange", clear);
}
function notifyDone(title, body, startedAt) {
  if (!pingWorthIt(startedAt, Date.now(), notifyEnabled()))
    return;
  playNotifySound();
  if (document.hidden) flashTitle(title);
  try {
    if (window.GhostNative) {
      window.GhostNative.jobDone(title, body);
      return;
    }
  } catch (e) {
  }
  try {
    if ("Notification" in window && Notification.permission === "granted")
      new Notification(title, { body });
  } catch (e) {
  }
}
function notifyRunDone(kind, name, ok, startedAt) {
  const payload = completionPayload(kind, name, ok);
  try {
    a11yAnnounce(completionWords(
      payload.kind,
      payload.name,
      payload.ok
    ).title + ": " + payload.name);
  } catch (e) {
  }
  const enabled = notifyEnabled();
  const hasBridge = !!(window.GhostNative && window.GhostNative.completionAlert);
  const decision = notifyRunDecision({
    enabled,
    worthIt: pingWorthIt(startedAt, Date.now(), enabled),
    hasBridge
  });
  if (decision === "off" || decision === "short")
    return;
  if (decision === "legacy") {
    const w = completionWords(
      payload.kind,
      payload.name,
      payload.ok
    );
    notifyDone(w.title, w.body, startedAt);
    return;
  }
  playNotifySound();
  if (document.hidden)
    flashTitle(payload.ok ? "\u2713 Run finished" : "\u2717 Run failed");
  completionAlertCall(window.GhostNative, payload);
}
function setNotifyEnabled(on) {
  try {
    localStorage.setItem(
      "ghostide-notify",
      on ? "1" : "0"
    );
  } catch (e) {
  }
  if (on && "Notification" in window && Notification.permission === "default")
    Notification.requestPermission().catch(() => {
    });
  refreshNotifyControls();
}
function refreshNotifyControls() {
  refreshNotifyBtn();
  const on = notifyEnabled();
  const p = $("setPing");
  if (p) p.checked = on;
  const b = $("setBgAlerts");
  if (b) b.checked = on;
}
function refreshNotifyBtn() {
  $("toolNotify").textContent = "Completion ping: " + (notifyEnabled() ? "on" : "off");
}
$("toolNotify").onclick = () => {
  setNotifyEnabled(!notifyEnabled());
};
refreshNotifyBtn();
window.__ghostCaptured = () => {
  loadFiles();
  $("runPane").classList.remove("hidden");
  $("runTitle").textContent = "Captured to project";
  $("runOut").textContent = "A shared note was added to captures.md in this workspace.";
};
var STUDIO_PUBKEY = "3100f973903b78380251c359db21ecd9a7543bfe4579a122ad1b0c1b5a2b880e";
var EDQ = (1n << 255n) - 19n;
var EDL = (1n << 252n) + 27742317777372353535851937790883648493n;
function edMod(a) {
  const r = a % EDQ;
  return r >= 0n ? r : r + EDQ;
}
function edPow(b, e) {
  let r = 1n, x = edMod(b);
  while (e > 0n) {
    if (e & 1n) r = r * x % EDQ;
    x = x * x % EDQ;
    e >>= 1n;
  }
  return r;
}
function edInv(x) {
  return edPow(x, EDQ - 2n);
}
var EDD = edMod(-121665n * edInv(121666n));
var EDI = edPow(2n, (EDQ - 1n) / 4n);
function edXrecover(y) {
  const xx = edMod((y * y - 1n) * edInv(edMod(EDD * y * y + 1n)));
  let x = edPow(xx, (EDQ + 3n) / 8n);
  if (edMod(x * x - xx) !== 0n) x = edMod(x * EDI);
  if (x % 2n !== 0n) x = EDQ - x;
  return x;
}
var EDB = [
  edXrecover(edMod(4n * edInv(5n))),
  edMod(4n * edInv(5n))
];
function edAdd(P, Q) {
  const t = edMod(EDD * P[0] * Q[0] * P[1] * Q[1]);
  return [
    edMod((P[0] * Q[1] + Q[0] * P[1]) * edInv(edMod(1n + t))),
    edMod((P[1] * Q[1] + P[0] * Q[0]) * edInv(edMod(1n - t)))
  ];
}
function edMul(P, e) {
  let R = [0n, 1n], Q = P;
  while (e > 0n) {
    if (e & 1n) R = edAdd(R, Q);
    Q = edAdd(Q, Q);
    e >>= 1n;
  }
  return R;
}
function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++)
    out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}
function edDecodeInt(bytes) {
  let n = 0n;
  for (let i = bytes.length - 1; i >= 0; i--)
    n = n << 8n | BigInt(bytes[i]);
  return n;
}
function edDecodePoint(bytes) {
  let y = edDecodeInt(bytes);
  const sign = y >> 255n & 1n;
  y &= (1n << 255n) - 1n;
  let x = edXrecover(y);
  if ((x & 1n) !== sign) x = EDQ - x;
  return [x, y];
}
async function edSha(bytes, alg) {
  const h = await crypto.subtle.digest(alg, bytes);
  return new Uint8Array(h);
}
async function edVerify(pubHex, sigHex, msgBytes) {
  try {
    const pub = hexToBytes(pubHex), sig = hexToBytes(sigHex);
    if (pub.length !== 32 || sig.length !== 64) return false;
    const R = edDecodePoint(sig.slice(0, 32));
    const A = edDecodePoint(pub);
    const S = edDecodeInt(sig.slice(32));
    if (S >= EDL) return false;
    const joined = new Uint8Array(64 + msgBytes.length);
    joined.set(sig.slice(0, 32), 0);
    joined.set(pub, 32);
    joined.set(msgBytes, 64);
    const h = edDecodeInt(await edSha(joined, "SHA-512"));
    const left = edMul(EDB, S);
    const right = edAdd(R, edMul(A, h));
    return left[0] === right[0] && left[1] === right[1];
  } catch (e) {
    return false;
  }
}
async function sha256hex(text) {
  const h = await edSha(
    new TextEncoder().encode(text),
    "SHA-256"
  );
  return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function packCanonical(pack) {
  const lines = [
    "ghostpack-v1",
    pack.type,
    pack.id,
    pack.version
  ];
  const entries = [];
  for (const rel of Object.keys(pack.files || {}).sort())
    entries.push(rel + "\n" + await sha256hex(pack.files[rel]));
  return lines.join("\n") + "\n" + entries.join("\n");
}
function packValidate(pack) {
  if (!pack || typeof pack !== "object")
    return "not a pack (no JSON object)";
  if (pack.app !== "ghostide" || pack.kind !== "ghostpack")
    return "not a GhostIDE pack";
  if (!["plugin", "template"].includes(pack.type))
    return "unknown pack type: " + pack.type;
  if (!pack.id || !/^[a-z0-9][a-z0-9-]*$/.test(pack.id))
    return "pack id is missing or unsafe";
  if (!pack.files || typeof pack.files !== "object" || !Object.keys(pack.files).length)
    return "pack has no files";
  for (const rel of Object.keys(pack.files)) {
    if (rel.startsWith("/") || rel.includes(".."))
      return "unsafe path in pack: " + rel;
    if (typeof pack.files[rel] !== "string")
      return "pack file is not text: " + rel;
  }
  if (!pack.signature || !/^[0-9a-f]{128}$/.test(pack.signature))
    return "pack is unsigned";
  return null;
}
async function packVerify(pack) {
  const bad = packValidate(pack);
  if (bad) return bad;
  const canon = await packCanonical(pack);
  const ok = await edVerify(
    STUDIO_PUBKEY,
    pack.signature,
    new TextEncoder().encode(canon)
  );
  return ok ? null : "SIGNATURE INVALID - refused";
}
try {
  window.__ghostEd = {
    edVerify,
    packCanonical,
    packValidate,
    packVerify,
    STUDIO_PUBKEY
  };
} catch (e) {
}
function packsInstalled() {
  try {
    return JSON.parse(
      localStorage.getItem("ghostide-packs") || "{}"
    );
  } catch (e) {
    return {};
  }
}
function packsSetInstalled(map) {
  localStorage.setItem(
    "ghostide-packs",
    JSON.stringify(map)
  );
}
function userTemplates() {
  try {
    return JSON.parse(localStorage.getItem(
      "ghostide-user-templates"
    ) || "[]");
  } catch (e) {
    return [];
  }
}
async function installPack(pack) {
  const bad = await packVerify(pack);
  if (bad) return bad;
  const written = [];
  if (pack.type === "plugin") {
    for (const rel of Object.keys(pack.files).sort()) {
      const path = "plugins/" + pack.id + "/" + rel;
      const r = await postJson(
        "/api/file",
        { path, content: pack.files[rel] }
      );
      if (r.error) return "write failed at " + path + ": " + r.error;
      written.push(path);
    }
    await discoverPlugins();
  } else {
    const tpl = pack.template || {};
    const entry = {
      id: pack.id,
      label: tpl.label || pack.name,
      blurb: tpl.blurb || pack.description || "",
      main: tpl.main || "",
      starter: tpl.starter || "",
      files: Object.keys(pack.files).sort().map((rel) => [rel, pack.files[rel]])
    };
    const list = userTemplates().filter((t) => t.id !== pack.id);
    list.push(entry);
    localStorage.setItem(
      "ghostide-user-templates",
      JSON.stringify(list)
    );
  }
  const map = packsInstalled();
  map[pack.id] = {
    type: pack.type,
    version: pack.version,
    name: pack.name,
    files: written
  };
  packsSetInstalled(map);
  return null;
}
async function uninstallPack(id) {
  const map = packsInstalled();
  const rec = map[id];
  if (!rec) return "not installed";
  if (rec.type === "plugin") {
    const d = await postJson(
      "/api/file/delete",
      { path: "plugins/" + id }
    );
    if (d.error) return d.error;
    await discoverPlugins();
  } else {
    localStorage.setItem(
      "ghostide-user-templates",
      JSON.stringify(userTemplates().filter((t) => t.id !== id))
    );
  }
  delete map[id];
  packsSetInstalled(map);
  return null;
}
async function openRegistry() {
  hideTools();
  $("todoTitle").textContent = "\u{1F4DA} Registry - Ghost Developer Studio shelf";
  const box = $("todoResults");
  box.innerHTML = '<div class="dim">Loading the shelf\u2026</div>';
  $("todoPanel").classList.remove("hidden");
  let reg = null;
  try {
    const own = await getJson("/api/file?path=" + encodeURIComponent(".ghostide/registry.json"));
    if (!own.error) reg = JSON.parse(own.content);
  } catch (e) {
  }
  if (!reg) {
    try {
      const r = await fetch("packs/registry.json");
      reg = await r.json();
    } catch (e) {
    }
  }
  if (!reg || !Array.isArray(reg.packs)) {
    box.innerHTML = '<div class="findRow">No registry found. The bundled shelf ships with the app; a workspace can override it with .ghostide/registry.json.</div>';
    return;
  }
  box.innerHTML = "";
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = (reg.shelf || "Registry") + " - every pack is signature-checked against the studio key before anything is written.";
  box.appendChild(head);
  const installed = packsInstalled();
  for (const entry of reg.packs) {
    const row = document.createElement("div");
    row.className = "findRow";
    const have = installed[entry.id];
    const label = document.createElement("span");
    label.textContent = (entry.type === "plugin" ? "\u{1F9E9} " : "\u{1F4C1} ") + entry.name + " v" + entry.version + " - " + entry.description + (have ? " (installed)" : "");
    row.appendChild(label);
    const btn = document.createElement("button");
    btn.textContent = have ? "Uninstall" : "Install";
    btn.onclick = async (ev) => {
      ev.stopPropagation();
      if (have) {
        const err2 = await uninstallPack(entry.id);
        if (err2) {
          alert(err2);
          return;
        }
        openRegistry();
        return;
      }
      btn.textContent = "Verifying\u2026";
      let pack;
      try {
        const r = await fetch("packs/" + entry.pack);
        pack = await r.json();
      } catch (e) {
        alert("Could not load " + entry.pack);
        openRegistry();
        return;
      }
      const err = await installPack(pack);
      if (err) {
        alert("Install refused: " + err);
      }
      openRegistry();
    };
    row.appendChild(btn);
    box.appendChild(row);
  }
}
$("toolRegistry").onclick = openRegistry;
function buildSnapshot(file, content, historyArr) {
  const who = {
    user: "YOU",
    assistant: "GHOST",
    system: "SYSTEM"
  };
  const chat = (historyArr || []).slice(-12).map((m) => ({
    who: who[m.role] || "GHOST",
    text: String(m.content || "").slice(0, 1500)
  }));
  return {
    file: file || "",
    content: String(content || "").slice(0, 2e5),
    chat
  };
}
try {
  window.__ghostClass = { buildSnapshot };
} catch (e) {
}
var classHost = null;
var classCode = null;
var classTimer = null;
var classNoteTimer = null;
var classNotesEl = null;
async function publishClassroom() {
  if (!classHost) return;
  let content = "";
  try {
    content = view.state.doc.toString();
  } catch (e) {
  }
  const snap = buildSnapshot(
    currentFile || "",
    content,
    history2
  );
  postJson(
    "/api/classroom/publish",
    { host: classHost, state: snap }
  );
}
async function refreshClassNotes() {
  const el = classNotesEl;
  if (!el || !classHost) return;
  const d = await getJson("/api/classroom/annotations?host=" + encodeURIComponent(classHost));
  if (d.error) return;
  el.textContent = "";
  if (!d.annotations.length) {
    el.textContent = "No annotations yet.";
    return;
  }
  for (const a of d.annotations) {
    const div = document.createElement("div");
    div.className = "findRow";
    div.textContent = "\u270E " + a.name + (a.line ? " \xB7 line " + a.line : "") + ": " + a.text;
    el.appendChild(div);
  }
}
function renderClassPanel(info) {
  const box = $("todoResults");
  box.textContent = "";
  if (!classHost) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = "\u25B6 Start sharing this session (read-only for viewers)";
    row.onclick = async () => {
      const d = await postJson("/api/classroom/start", {});
      if (d.error) {
        alert(d.error);
        return;
      }
      classHost = d.host;
      classCode = d.code;
      publishClassroom();
      classTimer = setInterval(publishClassroom, 450);
      classNoteTimer = setInterval(refreshClassNotes, 2e3);
      renderClassPanel(d.info);
    };
    box.appendChild(row);
    const hint = document.createElement("div");
    hint.className = "dim";
    hint.textContent = "Viewers on the same Wi-Fi open the classroom page, type the class code, and follow your code and chat live. They cannot edit; they can send notes.";
    box.appendChild(hint);
    return;
  }
  const head = document.createElement("div");
  head.className = "findRow";
  const urls = info && info.urls || [];
  head.textContent = "\u25CF Sharing - class code: " + classCode + (urls.length ? " - viewers: " + urls.join(", ") : " - viewers on this device: /classroom.html");
  box.appendChild(head);
  if (info && info.bound === "127.0.0.1") {
    const warn = document.createElement("div");
    warn.className = "dim";
    warn.textContent = "This server is bound to this device only. Viewers on other devices need the desktop hosting in LAN mode (start-lan).";
    box.appendChild(warn);
  }
  const notesTitle = document.createElement("div");
  notesTitle.className = "dim";
  notesTitle.textContent = "Annotations from viewers:";
  box.appendChild(notesTitle);
  const notes = document.createElement("div");
  notes.textContent = "No annotations yet.";
  box.appendChild(notes);
  classNotesEl = notes;
  const clear = document.createElement("div");
  clear.className = "findRow";
  clear.textContent = "\u{1F9F9} Clear annotations";
  clear.onclick = async () => {
    await postJson("/api/classroom/clear", { host: classHost });
    refreshClassNotes();
  };
  box.appendChild(clear);
  const stop = document.createElement("div");
  stop.className = "findRow";
  stop.textContent = "\u23F9 Stop sharing";
  stop.onclick = async () => {
    await postJson("/api/classroom/stop", { host: classHost });
    classHost = null;
    classCode = null;
    if (classTimer) clearInterval(classTimer);
    if (classNoteTimer) clearInterval(classNoteTimer);
    renderClassPanel(null);
  };
  box.appendChild(stop);
  refreshClassNotes();
}
function openClassroom() {
  hideTools();
  $("todoTitle").textContent = "\u{1F393} Classroom view";
  $("todoPanel").classList.remove("hidden");
  if (classHost) {
    getJson("/api/classroom/info").then((info) => renderClassPanel(info));
  } else renderClassPanel(null);
}
$("toolClassroom").onclick = openClassroom;
var TOUR_FILE = "tour/hello.py";
var TOUR_ORIGINAL = '# GhostIDE tour project. A tiny script we will run,\n# break, fix with Ghost, and restore from history.\ndef add(a, b):\n    return a + b\n\n\ndef main():\n    total = add(2, 3)\n    print("2 + 3 =", total)\n    print("Hello from your first GhostIDE run.")\n\n\nmain()\n';
var TOUR_STEPS = [
  {
    id: "open",
    title: "Open the tour file",
    text: "Welcome to GhostIDE. This short tour teaches the four moves that matter: run, break, fix with Ghost, and restore from history. First, open tour/hello.py from the Files list."
  },
  {
    id: "run",
    title: "Move 1: Run",
    text: "Tap \u25B6 Run at the top. The code runs right here, on this device, nothing uploaded. Watch the output pane."
  },
  {
    id: "break",
    title: "Move 2: Break it",
    text: 'Break it on purpose. In add(), change "return a + b" to "return a + c", then save (Ctrl/\u2318 S).'
  },
  {
    id: "error",
    title: "See the error",
    text: "Run it again. It should fail with a NameError. That output is useful: Ghost remembers errors and their fixes (Tools \u2192 Error memory)."
  },
  {
    id: "fix",
    title: "Move 3: Fix with Ghost",
    text: `Now fix it with Ghost's help: select the broken line and use the inline AI fix, or ask in chat: "fix the NameError in tour/hello.py". Then Run until it passes again.`
  },
  {
    id: "restore-break",
    title: "Move 4: Restore (setup)",
    text: "Last move: history. Delete the main() line at the very bottom of the file, and save."
  },
  {
    id: "restored",
    title: "Move 4: Restore",
    text: "Open Tools \u2192 Local history, choose the snapshot from before the deletion, and restore it. The main() call should come back."
  },
  {
    id: "done",
    title: "You have the moves",
    text: "That is the whole loop: run it, break it, let Ghost help fix it, and rewind with history when anything goes wrong. The sample stays in tour/ if you want to play more."
  }
];
function tourStepDone(stepId, ctx) {
  const hasCall = /(^|\n)main\(\)/.test(ctx.content || "");
  switch (stepId) {
    case "open":
      return ctx.file === TOUR_FILE;
    case "run":
      return !!ctx.lastRun && ctx.lastRun.file === TOUR_FILE && ctx.lastRun.code === 0;
    case "break":
      return (ctx.content || "").includes("a + c");
    case "error":
      return !!ctx.lastRun && ctx.lastRun.file === TOUR_FILE && ctx.lastRun.code !== 0 && /NameError/.test(ctx.lastRun.text || "");
    case "fix":
      return (ctx.content || "").includes("a + b") && !(ctx.content || "").includes("a + c") && !!ctx.lastRun && ctx.lastRun.file === TOUR_FILE && ctx.lastRun.code === 0;
    case "restore-break":
      return ctx.file === TOUR_FILE && !hasCall;
    case "restored":
      return !!ctx.sawDelete && hasCall;
    default:
      return false;
  }
}
try {
  window.__ghostTour = {
    TOUR_FILE,
    TOUR_ORIGINAL,
    TOUR_STEPS,
    tourStepDone
  };
} catch (e) {
}
var tour = {
  active: false,
  idx: 0,
  ctx: {
    file: "",
    content: "",
    lastRun: null,
    sawDelete: false
  },
  timer: null
};
function tourObserve(ev) {
  if (ev && ev.type === "run") tour.ctx.lastRun = ev;
}
function tourRender() {
  const step = TOUR_STEPS[tour.idx];
  if (!step) return;
  $("tourTitle").textContent = "\u{1F393} " + step.title;
  $("tourStep").textContent = "Step " + (tour.idx + 1) + " of " + TOUR_STEPS.length;
  $("tourBody").textContent = step.text;
  $("tourCard").classList.remove("hidden");
}
function tourTick() {
  if (!tour.active) return;
  tour.ctx.file = currentFile || "";
  try {
    tour.ctx.content = view.state.doc.toString();
  } catch (e) {
    tour.ctx.content = "";
  }
  const step = TOUR_STEPS[tour.idx];
  if (!step || step.id === "done") return;
  if (tourStepDone(step.id, tour.ctx)) {
    if (step.id === "restore-break")
      tour.ctx.sawDelete = true;
    tour.idx++;
    if (TOUR_STEPS[tour.idx] && TOUR_STEPS[tour.idx].id === "done") {
      try {
        localStorage.setItem(
          "ghostide-tour-done",
          "1"
        );
      } catch (e) {
      }
    }
    tourRender();
  }
}
async function startTour() {
  hideTools();
  const existing = await getJson("/api/file?path=" + encodeURIComponent(TOUR_FILE));
  if (existing.error) {
    await postJson("/api/file", {
      path: TOUR_FILE,
      content: TOUR_ORIGINAL
    });
    await postJson("/api/file", {
      path: "tour/README.md",
      content: "# Tour project\n\nhello.py is the first-run tour script. Run the tour again any time from Tools \u2192 Take the tour.\n"
    });
    loadFiles();
  }
  tour.active = true;
  tour.idx = 0;
  tour.ctx = {
    file: currentFile || "",
    content: "",
    lastRun: null,
    sawDelete: false
  };
  tourRender();
  if (tour.timer) clearInterval(tour.timer);
  tour.timer = setInterval(tourTick, 900);
}
function endTour() {
  tour.active = false;
  if (tour.timer) clearInterval(tour.timer);
  $("tourCard").classList.add("hidden");
  try {
    localStorage.setItem("ghostide-tour-done", "1");
  } catch (e) {
  }
}
$("toolTour").onclick = startTour;
$("tourExit").onclick = endTour;
$("tourSkip").onclick = () => {
  if (!tour.active) return;
  const step = TOUR_STEPS[tour.idx];
  if (step && step.id === "restore-break")
    tour.ctx.sawDelete = true;
  tour.idx = Math.min(tour.idx + 1, TOUR_STEPS.length - 1);
  tourRender();
};
$("tourChip").onclick = () => {
  $("tourChip").classList.add("hidden");
  startTour();
};
try {
  if (!localStorage.getItem("ghostide-tour-done") && !localStorage.getItem("ghostide-tour-seen")) {
    localStorage.setItem("ghostide-tour-seen", "1");
    $("tourChip").classList.remove("hidden");
  }
} catch (e) {
}
function thermalAction(status) {
  if (typeof status !== "number" || status < 0) return "ok";
  if (status >= 4) return "stop";
  if (status >= 3) return "warn";
  return "ok";
}
function thermalStatus() {
  try {
    if (window.GhostNative && window.GhostNative.thermalStatus)
      return window.GhostNative.thermalStatus();
  } catch (e) {
  }
  return -1;
}
try {
  window.__ghostThermal = { thermalAction };
} catch (e) {
}
var thermalWarned = false;
function thermalWatchdog() {
  const act = thermalAction(thermalStatus());
  if (act === "warn" && !thermalWarned) {
    thermalWarned = true;
    addMsg("SYSTEM", "\u{1F321} The device is getting warm. If it reaches severe heat, Ghost will pause generation to protect the battery.");
  }
  return act;
}
$("toolEco").onclick = () => {
  hideTools();
  openEco();
};
$("toolChangelog").onclick = async () => {
  hideTools();
  $("todoTitle").textContent = "\u{1F4CB} What's new";
  const box = $("todoResults");
  box.innerHTML = '<div class="dim">Loading\u2026</div>';
  $("todoPanel").classList.remove("hidden");
  try {
    const r = await fetch("changelog.json");
    const d = await r.json();
    box.textContent = "";
    for (const e of d.entries || []) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = "v" + e.version + " \xB7 " + e.date + " \xB7 " + e.goal + " - " + e.summary;
      box.appendChild(row);
    }
    if (!box.children.length)
      box.textContent = "No changelog entries yet.";
  } catch (e) {
    box.textContent = "Changelog unavailable here.";
  }
};
async function quietUpdateCheck() {
  try {
    const last = Number(localStorage.getItem(
      "ghostide-update-check"
    ) || 0);
    if (Date.now() - last < 24 * 3600 * 1e3) return;
    localStorage.setItem(
      "ghostide-update-check",
      String(Date.now())
    );
    const r = await fetch("/api/update/check");
    const d = await r.json();
    if (!d.ok || !d.updateAvailable) return;
    if (localStorage.getItem("ghostide-update-dismissed") === d.latest) return;
    const pill = $("updatePill");
    pill.textContent = "\u2B06 v" + d.latest + " available";
    pill.classList.remove("hidden");
    pill.onclick = () => {
      if (d.url && /^https?:\/\//i.test(d.url))
        window.open(d.url, "_blank", "noopener");
      localStorage.setItem(
        "ghostide-update-dismissed",
        d.latest
      );
      pill.classList.add("hidden");
    };
  } catch (e) {
  }
}
setTimeout(quietUpdateCheck, 5e3);
var IMG_EXTS = [
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg",
  "bmp",
  "ico",
  "avif"
];
var assetSortBySize = true;
function fmtSize(n) {
  if (n == null) return "?";
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / (1024 * 1024)).toFixed(2) + " MB";
}
async function openAssets() {
  $("assetPanel").classList.remove("hidden");
  $("toolsPanel").classList.add("hidden");
  const r = await fetch("/api/files");
  const d = await r.json();
  const imgs = (d.files || []).filter((f) => f.type === "file" && IMG_EXTS.includes(
    (f.path.split(".").pop() || "").toLowerCase()
  ));
  imgs.sort((a, b) => assetSortBySize ? (b.size || 0) - (a.size || 0) : a.path.localeCompare(b.path));
  const grid = $("assetGrid");
  grid.innerHTML = "";
  if (!imgs.length) {
    grid.innerHTML = '<div class="dim">No images in this workspace yet. The icon maker below can create some.</div>';
  }
  imgs.forEach((f, i) => {
    const card = document.createElement("div");
    card.className = "assetCard" + (assetSortBySize && i === 0 && imgs.length > 1 ? " heaviest" : "");
    const img = document.createElement("img");
    img.loading = "lazy";
    img.src = "/api/raw?path=" + encodeURIComponent(f.path);
    img.alt = f.path;
    const name = document.createElement("div");
    name.className = "aName";
    name.textContent = f.path;
    const meta = document.createElement("div");
    meta.className = "aMeta";
    meta.textContent = fmtSize(f.size) + (assetSortBySize && i === 0 && imgs.length > 1 ? " \xB7 \u{1F418} heaviest" : "");
    img.onload = () => {
      meta.textContent = img.naturalWidth + "\xD7" + img.naturalHeight + " \xB7 " + meta.textContent;
    };
    card.append(img, name, meta);
    card.onclick = () => {
      $("previewTitle").textContent = "Preview: " + f.path;
      const body = $("previewBody");
      body.innerHTML = "";
      const big = document.createElement("img");
      big.src = img.src;
      big.alt = f.path;
      body.appendChild(big);
      $("previewPanel").classList.remove("hidden");
    };
    grid.appendChild(card);
  });
  drawIcon();
}
function drawIcon() {
  const cv = $("iconCanvas");
  const ctx = cv.getContext("2d");
  const S = cv.width;
  ctx.clearRect(0, 0, S, S);
  const shape = $("iconShape").value;
  if (shape !== "none") {
    ctx.fillStyle = $("iconBg").value;
    ctx.beginPath();
    if (shape === "circle") {
      ctx.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2);
    } else if (shape === "rounded") {
      ctx.roundRect(4, 4, S - 8, S - 8, 96);
    } else {
      ctx.rect(4, 4, S - 8, S - 8);
    }
    ctx.fill();
  }
  const glyph = $("iconText").value || "\u{1F47B}";
  ctx.fillStyle = $("iconFg").value;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "300px system-ui, sans-serif";
  ctx.fillText(glyph, S / 2, S / 2 + 12);
}
async function makeIconSet() {
  drawIcon();
  const sizes = [
    [48, "icons/icon-48.png"],
    [72, "icons/icon-72.png"],
    [96, "icons/icon-96.png"],
    [144, "icons/icon-144.png"],
    [192, "icons/icon-192.png"],
    [512, "icons/icon-512.png"],
    [180, "icons/apple-touch-icon.png"],
    [32, "icons/favicon-32.png"]
  ];
  let ok = 0;
  for (const [size, path] of sizes) {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    c.getContext("2d").drawImage($("iconCanvas"), 0, 0, size, size);
    const b64 = c.toDataURL("image/png").split(",")[1];
    const r = await fetch("/api/file64", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, base64: b64 })
    });
    const d = await r.json();
    if (!d.error) ok++;
  }
  $("iconMsg").textContent = "Wrote " + ok + " icon files to icons/ (48-512 px, Apple touch icon, favicon).";
  loadFiles();
}
$("toolAssets").onclick = openAssets;
$("assetClose").onclick = () => $("assetPanel").classList.add("hidden");
$("assetSortBtn").onclick = () => {
  assetSortBySize = !assetSortBySize;
  $("assetSortBtn").textContent = assetSortBySize ? "Largest first" : "Name A-Z";
  openAssets();
};
$("iconMakeBtn").onclick = makeIconSet;
for (const id of ["iconText", "iconShape", "iconBg", "iconFg"]) {
  $(id).addEventListener("input", drawIcon);
}
var API_SAVE_PATH = ".ghostide/api-requests.json";
var apiSavedList = [];
function apiParseHeaders(text) {
  const out = {};
  for (const line of (text || "").split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}
function apiForm() {
  return {
    method: $("apiMethod").value,
    url: $("apiUrl").value.trim(),
    headers: apiParseHeaders($("apiHeaders").value),
    headersText: $("apiHeaders").value,
    body: $("apiBody").value
  };
}
function apiFill(r) {
  $("apiMethod").value = r.method || "GET";
  $("apiUrl").value = r.url || "";
  $("apiHeaders").value = r.headersText || Object.entries(r.headers || {}).map(([k, v]) => k + ": " + v).join("\n");
  $("apiBody").value = r.body || "";
}
function apiHistory() {
  try {
    return JSON.parse(
      localStorage.getItem("ghostide-api-history") || "[]"
    );
  } catch (e) {
    return [];
  }
}
function apiRenderHistory() {
  const wrap = $("apiHistory");
  wrap.innerHTML = "";
  const hist = apiHistory();
  if (!hist.length) return;
  const label = document.createElement("span");
  label.className = "dim";
  label.textContent = "History: ";
  wrap.appendChild(label);
  for (const h of hist) {
    const b = document.createElement("button");
    b.textContent = h.method + " " + h.status + " " + (h.url.length > 42 ? h.url.slice(0, 42) + "\u2026" : h.url);
    b.title = h.url;
    b.onclick = () => apiFill(h);
    wrap.appendChild(b);
  }
}
function apiRenderSaved() {
  const wrap = $("apiSaved");
  wrap.innerHTML = "";
  if (!apiSavedList.length) return;
  const label = document.createElement("span");
  label.className = "dim";
  label.textContent = "Saved in this project: ";
  wrap.appendChild(label);
  apiSavedList.forEach((r, i) => {
    const b = document.createElement("button");
    b.textContent = r.name;
    b.onclick = () => apiFill(r);
    wrap.appendChild(b);
    const x = document.createElement("button");
    x.textContent = "\u2715";
    x.title = "Delete " + r.name;
    x.setAttribute("aria-label", "Delete " + r.name);
    x.onclick = async () => {
      apiSavedList.splice(i, 1);
      await apiPersistSaved();
      apiRenderSaved();
    };
    wrap.appendChild(x);
  });
}
async function apiLoadSaved() {
  try {
    const r = await fetch("/api/file?path=" + encodeURIComponent(API_SAVE_PATH));
    const d = await r.json();
    if (d.content) {
      apiSavedList = JSON.parse(d.content).requests || [];
    }
  } catch (e) {
    apiSavedList = [];
  }
  apiRenderSaved();
}
async function apiPersistSaved() {
  await fetch("/api/file", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      path: API_SAVE_PATH,
      content: JSON.stringify({ requests: apiSavedList }, null, 2)
    })
  });
}
async function apiSendNow() {
  const form = apiForm();
  if (!form.url) {
    $("apiStatus").textContent = "Enter a URL first.";
    return;
  }
  $("apiStatus").textContent = "Sending\u2026";
  $("apiResp").textContent = "";
  $("apiRespHeaders").textContent = "";
  const r = await fetch("/api/http", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(form)
  });
  const d = await r.json();
  if (d.error) {
    $("apiStatus").textContent = "\u26A0 " + d.error;
    return;
  }
  $("apiStatus").textContent = "Status " + d.status + " \xB7 " + d.ms + " ms \xB7 " + d.size + " bytes" + (d.truncated ? " (body capped at 512 KB)" : "");
  $("apiRespHeaders").textContent = (d.headers || []).map(([k, v]) => k + ": " + v).join("\n");
  let body = d.body || "";
  try {
    body = JSON.stringify(JSON.parse(body), null, 2);
  } catch (e) {
  }
  $("apiResp").textContent = body;
  const hist = apiHistory();
  hist.unshift({
    ...form,
    status: d.status,
    t: (/* @__PURE__ */ new Date()).toISOString()
  });
  localStorage.setItem(
    "ghostide-api-history",
    JSON.stringify(hist.slice(0, 20))
  );
  apiRenderHistory();
}
function openApi() {
  $("apiPanel").classList.remove("hidden");
  $("toolsPanel").classList.add("hidden");
  apiLoadSaved();
  apiRenderHistory();
}
$("toolApi").onclick = openApi;
$("apiClose").onclick = () => $("apiPanel").classList.add("hidden");
$("apiSend").onclick = apiSendNow;
$("apiSaveBtn").onclick = async () => {
  const form = apiForm();
  if (!form.url) {
    $("apiStatus").textContent = "Enter a URL first.";
    return;
  }
  const name = prompt(
    "Name this request:",
    form.method + " " + form.url.split("/").slice(-1)[0]
  );
  if (!name) return;
  apiSavedList.push({ name, ...form });
  await apiPersistSaved();
  apiRenderSaved();
  $("apiStatus").textContent = 'Saved "' + name + '" to ' + API_SAVE_PATH;
};
async function reaLoadStatus() {
  const el = $("reaStatus");
  el.textContent = "checking\u2026";
  try {
    const r = await fetch("/api/rea/status");
    const d = await r.json();
    if (!d.found) {
      el.textContent = "REA: not installed on this machine. " + (d.hint || "GhostRE below still works.");
      return;
    }
    const prov = d.providers || {};
    const parts = Object.keys(prov).map((k) => k + ": " + (prov[k] ? "ready" : "missing"));
    el.textContent = "REA " + (d.version || "") + " at " + d.path + (d.healthy === false ? " \xB7 doctor: providers missing" : "") + (parts.length ? " \xB7 " + parts.join(" \xB7 ") : "");
  } catch (e) {
    el.textContent = "REA status unavailable on this build; GhostRE below still works.";
  }
}
function openReverse() {
  hideTools();
  $("reversePanel").classList.remove("hidden");
  if (!$("reaPath").value && currentFile)
    $("reaPath").value = currentFile;
  reaLoadStatus();
  $("reversePanel").scrollIntoView({ block: "nearest" });
}
$("toolReverse").onclick = openReverse;
$("reaClose").onclick = () => $("reversePanel").classList.add("hidden");
$("reaRefresh").onclick = reaLoadStatus;
$("reaRun").onclick = async () => {
  const tool = $("reaTool").value;
  const path = $("reaPath").value.trim() || currentFile || "";
  const out = $("reaOut"), msg = $("reaMsg");
  if (!path) {
    msg.textContent = "Open a file or type a workspace path first.";
    return;
  }
  msg.textContent = "Analyzing " + path + "\u2026";
  out.textContent = "";
  try {
    if (tool === "ghostre") {
      const d2 = await postJson("/api/ghostre/run", { path });
      if (d2.error) {
        msg.textContent = d2.error;
        return;
      }
      msg.textContent = "GhostRE \xB7 " + (d2.output ? "done" : "done");
      out.textContent = d2.output || "";
      return;
    }
    const d = await postJson(
      "/api/rea/run",
      { command: tool, path }
    );
    if (d.error) {
      msg.textContent = d.error;
      return;
    }
    const s = d.summary || {};
    msg.textContent = "REA \xB7 " + (s.operation || tool) + (s.format ? " \xB7 format: " + s.format : "") + (s.provider ? " \xB7 " + s.provider : "") + " \xB7 full Evidence saved to " + d.evidenceFile;
    out.textContent = (d.output || "").slice(0, 12e3);
  } catch (e) {
    msg.textContent = "Analysis failed: " + e;
  }
};
var dbState = { path: null, write: false, tables: [] };
async function dbPost(url, body) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return r.json();
}
function dbRenderGrid(cols, rows) {
  const t = $("dbGrid");
  t.innerHTML = "";
  if (!cols.length) return;
  const head = document.createElement("tr");
  for (const c of cols) {
    const th = document.createElement("th");
    th.textContent = c;
    head.appendChild(th);
  }
  t.appendChild(head);
  for (const row of rows) {
    const tr = document.createElement("tr");
    for (const v of row) {
      const td = document.createElement("td");
      td.textContent = v === null ? "NULL" : String(v);
      if (v === null) td.className = "dim";
      tr.appendChild(td);
    }
    t.appendChild(tr);
  }
}
async function dbRun(sql) {
  const d = await dbPost("/api/db/query", {
    path: dbState.path,
    sql,
    write: dbState.write
  });
  if (d.error) {
    $("dbMsg").textContent = "\u26A0 " + d.error;
    return;
  }
  if (d.columns && d.columns.length) {
    dbRenderGrid(d.columns, d.rows);
    $("dbMsg").textContent = d.rows.length + " row(s) in " + d.ms + " ms" + (d.truncated ? " (capped at 500)" : "");
  } else {
    $("dbGrid").innerHTML = "";
    $("dbMsg").textContent = "Done: " + d.rowcount + " row(s) affected in " + d.ms + " ms";
  }
}
async function dbLoadInfo() {
  const d = await dbPost("/api/db/info", { path: dbState.path });
  if (d.error) {
    $("dbMsg").textContent = "\u26A0 " + d.error;
    return;
  }
  dbState.tables = d.tables;
  const wrap = $("dbTables");
  wrap.innerHTML = "";
  for (const t of d.tables) {
    const b = document.createElement("button");
    b.textContent = "\u{1F5C4}\uFE0F " + t.name + " (" + t.count + ")";
    b.onclick = () => {
      $("dbSchema").textContent = t.name + ": " + t.columns.map((c) => c.name + " " + (c.type || "") + (c.pk ? " PK" : "")).join(", ");
      $("dbSql").value = 'SELECT * FROM "' + t.name + '" LIMIT 100';
      dbRun($("dbSql").value);
    };
    wrap.appendChild(b);
  }
  $("dbMsg").textContent = d.tables.length + " table(s). Tap a table to preview it, or write a query.";
}
function openDbStudio(path) {
  dbState.path = path;
  dbState.write = false;
  $("dbWriteBtn").textContent = "\u{1F512} Read-only";
  $("dbTitle").textContent = "\u{1F5C4}\uFE0F " + path;
  $("dbPanel").classList.remove("hidden");
  $("dbSchema").textContent = "";
  $("dbGrid").innerHTML = "";
  $("dbSql").value = "";
  dbLoadInfo();
}
$("dbClose").onclick = () => $("dbPanel").classList.add("hidden");
$("dbWriteBtn").onclick = () => {
  dbState.write = !dbState.write;
  $("dbWriteBtn").textContent = dbState.write ? "\u{1F513} Edits allowed" : "\u{1F512} Read-only";
  $("dbMsg").textContent = dbState.write ? "Write mode ON: INSERT/UPDATE/DELETE will change the file." : "Read-only mode.";
};
$("dbRunBtn").onclick = () => {
  const sql = $("dbSql").value.trim();
  if (sql) dbRun(sql);
};
function startDictation(target) {
  if (window.GhostVoice && window.GhostVoice.dictate) {
    window.GhostVoice.dictate(target);
  } else {
    alert("Voice dictation uses the phone's speech recognizer, so it is a phone feature. On desktop, typing is the way.");
  }
}
$("voiceBtn").onclick = () => startDictation("editor");
var VOICE_COMMANDS = [
  [/^save( file)?\.?$/i, () => saveFile()],
  [/^run( it| the file| file)?\.?$/i, () => $("runBtn").click()],
  [/^new file\.?$/i, () => $("newFileBtn").click()]
];
window.__ghostVoiceResult = (target, text) => {
  if (!text) return;
  const said = text.trim();
  const ask = said.match(/^ask ghost[:,]?\s+(.+)$/i);
  if (ask) {
    $("chatText").value = ask[1];
    sendChat();
    return;
  }
  for (const [re, fn] of VOICE_COMMANDS) {
    if (re.test(said)) {
      fn();
      return;
    }
  }
  if (target === "editor") {
    const sel = view.state.selection.main;
    view.dispatch({
      changes: { from: sel.from, to: sel.to, insert: text },
      selection: { anchor: sel.from + text.length }
    });
    view.focus();
  } else {
    const box = $("chatText");
    box.value = box.value ? box.value + " " + text : text;
    box.focus();
  }
};
var voicePromptForce = false;
var voicePromptSession = null;
function voicePromptAvailable() {
  if (voicePromptForce) return true;
  try {
    return !!(window.GhostVoice && typeof window.GhostVoice.startComposerDictation === "function");
  } catch (e) {
    return false;
  }
}
function voicePromptForced(v) {
  voicePromptForce = !!v;
  applyVoicePromptVisibility();
}
function voiceCleanup(text) {
  let t = String(text == null ? "" : text);
  t = t.replace(/\s+/g, " ").trim();
  t = t.replace(/([.!?])([A-Za-z])/g, "$1 $2");
  return t;
}
function voiceJoin(base, addition) {
  const b = String(base == null ? "" : base);
  const a = String(addition == null ? "" : addition);
  if (!a) return b;
  if (!b) return a;
  return /\s$/.test(b) ? b + a : b + " " + a;
}
function voicePartialText(base, partial) {
  return voiceJoin(base, String(partial == null ? "" : partial).replace(/\s+/g, " "));
}
function voiceFinalText(base, heard) {
  return voiceJoin(base, voiceCleanup(heard));
}
function voiceStateMessage(state, kind) {
  switch (state) {
    case "listening":
      return kind === "device" ? "Listening. On-device recognition: your voice stays on this phone." : "Listening. The system speech service is hearing you, and it may use the network.";
    case "done":
      return "Dictated text is in the box above. Edit it, then tap Send when you are ready.";
    case "unavailable":
      return "No speech recogniser is available on this phone, so dictation cannot run.";
    case "denied":
      return "Microphone permission is off, so dictation cannot start. You can grant it in Android Settings, Apps, GhostIDE, Permissions, Microphone.";
    case "network":
      return "The speech service needs a network connection and could not get one. Nothing was dictated.";
    case "nomatch":
      return "I did not catch that. Nothing was added to the box.";
    case "busy":
      return "The speech recogniser is busy right now. Give it a moment and try again.";
    default:
      return "Dictation stopped with an error. Nothing was sent.";
  }
}
function setVoiceStatus(text) {
  const el = $("voiceStatus");
  if (!el) return;
  el.textContent = text || "";
  el.classList.toggle("hidden", !text);
}
function setVoiceMicListening(on) {
  const mic = $("chatMic");
  if (!mic) return;
  mic.classList.toggle("listening", !!on);
  mic.textContent = on ? "\u23F9" : "\u{1F3A4}";
  mic.title = on ? "Stop dictating" : "Dictate a message (phone)";
}
function applyVoicePromptVisibility() {
  const mic = $("chatMic");
  if (!mic) return;
  mic.classList.toggle(
    "hidden",
    !voicePromptAvailable()
  );
}
function endVoicePromptSession(restore) {
  if (voicePromptSession && restore) {
    const box = $("chatText");
    if (box) box.value = voicePromptSession.base;
  }
  voicePromptSession = null;
  setVoiceMicListening(false);
}
function toggleVoicePrompt() {
  if (voicePromptSession) {
    try {
      window.GhostVoice.stopComposerDictation();
    } catch (e) {
    }
    return;
  }
  if (!voicePromptAvailable()) return;
  const box = $("chatText");
  voicePromptSession = { base: box ? box.value : "" };
  setVoiceMicListening(true);
  setVoiceStatus("");
  try {
    window.GhostVoice.startComposerDictation();
  } catch (e) {
    endVoicePromptSession(true);
    setVoiceStatus(voiceStateMessage("error"));
  }
}
window.__ghostVoicePromptState = (state, kind) => {
  if (state === "listening") {
    if (!voicePromptSession) {
      const box = $("chatText");
      voicePromptSession = { base: box ? box.value : "" };
    }
    setVoiceMicListening(true);
    setVoiceStatus(voiceStateMessage("listening", kind));
    return;
  }
  endVoicePromptSession(true);
  setVoiceStatus(voiceStateMessage(state, kind));
};
window.__ghostVoicePromptPartial = (text) => {
  if (!voicePromptSession) return;
  const box = $("chatText");
  if (box) box.value = voicePartialText(
    voicePromptSession.base,
    text
  );
};
window.__ghostVoicePromptFinal = (text) => {
  if (!voicePromptSession) return;
  const box = $("chatText");
  const base = voicePromptSession.base;
  voicePromptSession = null;
  setVoiceMicListening(false);
  if (box) {
    box.value = voiceFinalText(base, text);
    box.focus();
    try {
      box.setSelectionRange(
        box.value.length,
        box.value.length
      );
    } catch (e) {
    }
  }
  setVoiceStatus(voiceStateMessage("done"));
};
try {
  const mic = $("chatMic");
  if (mic) mic.onclick = () => toggleVoicePrompt();
  applyVoicePromptVisibility();
  window.__ghostVoicePrompt = {
    voicePromptAvailable,
    voicePromptForced,
    voiceCleanup,
    voiceJoin,
    voicePartialText,
    voiceFinalText,
    voiceStateMessage,
    toggleVoicePrompt
  };
} catch (e) {
}
var pairOn = false;
var pairId = "";
var pairName = "";
var pairPeers = [];
var pairConflict = null;
var pairBase = {};
var pairTimers = [];
function fnv1a(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return ("0000000" + h.toString(16)).slice(-8);
}
function pairDecide(base, mine, server) {
  if (server === base && mine === base) return "clean";
  if (server === base) return "save";
  if (mine === base) return "reload";
  if (mine === server) return "insync";
  return "conflict";
}
function pairNoteOpened(path, content) {
  if (content != null) pairBase[path] = fnv1a(content);
}
function pairNoteSaved() {
  if (currentFile)
    pairBase[currentFile] = fnv1a(view.state.doc.toString());
}
function pairInit() {
  try {
    pairOn = localStorage.getItem("ghostide-pair-on") === "1";
    pairId = localStorage.getItem("ghostide-pair-id") || "";
    if (!pairId) {
      pairId = "d" + Math.random().toString(36).slice(2, 10);
      localStorage.setItem("ghostide-pair-id", pairId);
    }
    pairName = localStorage.getItem("ghostide-pair-name") || "";
    if (!pairName) {
      pairName = (/android/i.test(navigator.userAgent) ? "phone" : "desktop") + "-" + pairId.slice(-3);
    }
  } catch (e) {
    pairOn = false;
  }
  if (pairOn) pairStartLoops();
  renderPairChip();
}
function pairStartLoops() {
  pairStopLoops();
  pairHeartbeat();
  pairTimers.push(setInterval(pairHeartbeat, 5e3));
  pairTimers.push(setInterval(pairPoll, 8e3));
}
function pairStopLoops() {
  for (const t of pairTimers) clearInterval(t);
  pairTimers = [];
}
function renderPairChip() {
  const chip = $("pairChip");
  if (!pairOn) {
    chip.classList.add("hidden");
    return;
  }
  chip.classList.remove("hidden");
  chip.textContent = pairConflict ? "\u{1F465}\u26A0 conflict" : "\u{1F465} " + (pairPeers.length + 1);
}
$("pairChip").onclick = () => openPair();
async function pairHeartbeat() {
  if (!pairOn) return;
  try {
    const d = await postJson("/api/pair/heartbeat", {
      id: pairId,
      name: pairName,
      file: currentFile || "",
      dirty: !!dirty
    });
    pairPeers = (d.peers || []).filter(
      (x) => x.id !== pairId
    );
  } catch (e) {
  }
  renderPairChip();
}
async function pairPoll() {
  if (!pairOn || !currentFile || pairConflict) return;
  try {
    const r = await fetch("/api/file?path=" + encodeURIComponent(currentFile));
    const d = await r.json();
    if (d.error || d.content == null) return;
    const server = fnv1a(d.content);
    const mine = fnv1a(view.state.doc.toString());
    const base = pairBase[currentFile] || server;
    pairBase[currentFile] = base;
    const what = pairDecide(base, mine, server);
    if (what === "reload") {
      const pos = Math.min(
        view.state.selection.main.head,
        d.content.length
      );
      accepting = true;
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: d.content
        },
        selection: { anchor: pos }
      });
      accepting = false;
      pairBase[currentFile] = server;
      addMsg("SYSTEM", "\u{1F465}\u21BB " + currentFile + " was updated by a paired device - reloaded.");
    } else if (what === "insync") {
      pairBase[currentFile] = server;
    } else if (what === "conflict") {
      pairConflict = { path: currentFile, conflictPath: null };
      renderPairChip();
      addMsg("SYSTEM", "\u{1F465}\u26A0 " + currentFile + " changed on the server while you were editing it. Saves to it are paused - open Pair mode (Tools) to resolve. Your edits are safe in the editor.");
    }
  } catch (e) {
  }
}
async function pairGuardSave() {
  if (!pairOn || !currentFile) return false;
  if (pairConflict && pairConflict.path === currentFile) {
    alert("This file has an unresolved pair conflict. Resolve it in Tools, Pair mode - your work is safe in the editor and the conflict copy.");
    return true;
  }
  if (pairConflict) return false;
  try {
    const r = await fetch("/api/file?path=" + encodeURIComponent(currentFile));
    const d = await r.json();
    if (d.error || d.content == null) return false;
    const server = fnv1a(d.content);
    const mine = fnv1a(view.state.doc.toString());
    const base = pairBase[currentFile] || server;
    if (pairDecide(base, mine, server) !== "conflict")
      return false;
    const cpath = currentFile + ".conflict-" + pairName;
    const w = await postJson("/api/file", {
      path: cpath,
      content: view.state.doc.toString()
    });
    if (w.error) {
      alert(w.error);
      return true;
    }
    pairConflict = { path: currentFile, conflictPath: cpath };
    setSaveState("\u26A0 pair conflict - yours is in " + cpath);
    addMsg("SYSTEM", "\u{1F465}\u26A0 Save protected: " + currentFile + " has newer work from a paired device, so your version went to " + cpath + " instead of overwriting it. Resolve in Tools, Pair mode.");
    renderPairChip();
    return true;
  } catch (e) {
    return false;
  }
}
async function openPair() {
  hideTools();
  $("todoTitle").textContent = "Pair mode";
  const box = $("todoResults");
  box.innerHTML = "";
  $("todoPanel").classList.remove("hidden");
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = pairOn ? 'Pair mode is ON. You are "' + pairName + '". Everyone must open the SAME GhostIDE server: desktop on your LAN, phone joins from its Models screen (Pair with a desktop).' : "Pair mode is OFF. Turn it on here, on every device that shares this server.";
  box.appendChild(head);
  const tgl = document.createElement("div");
  tgl.className = "findRow";
  tgl.textContent = pairOn ? "\u23F8 Turn pair mode off" : "\u25B6 Turn pair mode on";
  tgl.onclick = () => {
    pairOn = !pairOn;
    try {
      localStorage.setItem(
        "ghostide-pair-on",
        pairOn ? "1" : "0"
      );
    } catch (e) {
    }
    if (pairOn) pairStartLoops();
    else {
      pairStopLoops();
      pairPeers = [];
    }
    renderPairChip();
    openPair();
  };
  box.appendChild(tgl);
  const nm = document.createElement("div");
  nm.className = "findRow";
  nm.textContent = "\u270E Device name: " + pairName;
  nm.onclick = () => {
    const v = prompt("Name for this device:", pairName);
    if (v && v.trim()) {
      pairName = v.trim().slice(0, 40);
      try {
        localStorage.setItem("ghostide-pair-name", pairName);
      } catch (e) {
      }
      pairHeartbeat();
      openPair();
    }
  };
  box.appendChild(nm);
  if (pairConflict) {
    const c = pairConflict;
    const info = document.createElement("div");
    info.className = "dim";
    info.textContent = "\u26A0 Conflict on " + c.path + (c.conflictPath ? " - your version is in " + c.conflictPath : "") + ". The server copy was not overwritten.";
    box.appendChild(info);
    if (c.path !== currentFile) {
      const op = document.createElement("div");
      op.className = "findRow";
      op.textContent = "\u{1F4C2} Open " + c.path + " to resolve";
      op.onclick = () => {
        $("todoPanel").classList.add("hidden");
        openFile(c.path);
      };
      box.appendChild(op);
    } else {
      const km = document.createElement("div");
      km.className = "findRow";
      km.textContent = "\u2B06 Keep mine (overwrite the server copy with my editor)";
      km.onclick = async () => {
        const w = await postJson("/api/file", {
          path: c.path,
          content: view.state.doc.toString()
        });
        if (w.error) {
          alert(w.error);
          return;
        }
        pairBase[c.path] = fnv1a(
          view.state.doc.toString()
        );
        pairConflict = null;
        dirty = false;
        tabDirty.set(c.path, false);
        renderTabs();
        renderPairChip();
        addMsg("SYSTEM", "\u{1F465} Conflict resolved: your version won for " + c.path + ".");
        openPair();
      };
      box.appendChild(km);
      const ks = document.createElement("div");
      ks.className = "findRow";
      ks.textContent = "\u2B07 Use the server version (my edits stay in the conflict copy)";
      ks.onclick = async () => {
        if (!c.conflictPath) {
          c.conflictPath = c.path + ".conflict-" + pairName;
          const w = await postJson("/api/file", {
            path: c.conflictPath,
            content: view.state.doc.toString()
          });
          if (w.error) {
            alert(w.error);
            return;
          }
        }
        const r = await fetch("/api/file?path=" + encodeURIComponent(c.path));
        const d = await r.json();
        if (d.error) {
          alert(d.error);
          return;
        }
        accepting = true;
        view.dispatch({ changes: {
          from: 0,
          to: view.state.doc.length,
          insert: d.content
        } });
        accepting = false;
        pairBase[c.path] = fnv1a(d.content);
        pairConflict = null;
        dirty = false;
        tabDirty.set(c.path, false);
        renderTabs();
        renderPairChip();
        addMsg("SYSTEM", "\u{1F465} Conflict resolved: server version loaded for " + c.path + ".");
        openPair();
      };
      box.appendChild(ks);
      if (c.conflictPath) {
        const oc = document.createElement("div");
        oc.className = "findRow";
        oc.textContent = "\u{1F441} Open my conflict copy (" + c.conflictPath + ")";
        oc.onclick = () => {
          $("todoPanel").classList.add("hidden");
          openFile(c.conflictPath);
        };
        box.appendChild(oc);
      }
    }
  }
  if (pairOn) {
    const codeRow = document.createElement("div");
    codeRow.className = "dim";
    box.appendChild(codeRow);
    fetch("/api/pair/code").then((r) => r.ok ? r.json() : null).then((d) => {
      codeRow.textContent = d && d.code ? "Pairing code for this host: " + d.code + " - a new device enters it once to pair. It resets when the server restarts." : "This device is a guest here; the pairing code is shown on the host.";
    }).catch(() => {
      codeRow.textContent = "";
    });
    const fpRow = document.createElement("div");
    fpRow.className = "dim";
    box.appendChild(fpRow);
    fetch("/api/pair/certfp").then((r) => r.ok ? r.json() : null).then((d) => {
      if (!d) {
        fpRow.textContent = "";
        return;
      }
      fpRow.textContent = d.tls && d.fingerprint ? "LAN encryption is ON for this host. Certificate fingerprint: " + d.fingerprint + " - a guest checks this matches the fingerprint in their browser before entering the code." : "LAN encryption is OFF for this host right now: if LAN mode is on, guests pair over plain HTTP. Pair only on networks you trust.";
    }).catch(() => {
      fpRow.textContent = "";
    });
    const pairStateRow = document.createElement("div");
    box.appendChild(pairStateRow);
    if (storedPairToken()) {
      pairStateRow.className = "findRow";
      pairStateRow.textContent = "This device is paired with this host" + (storedPairRole() === "viewer" ? " as a VIEW-ONLY guest (can look, not change)" : "") + ". Tap to unpair: the stored token is forgotten on this device.";
      pairStateRow.onclick = () => {
        try {
          localStorage.removeItem(PAIR_TOKEN_KEY);
          localStorage.removeItem(
            "ghostide-pair-role:" + location.host
          );
        } catch (e) {
        }
        pairStateRow.className = "dim";
        pairStateRow.textContent = "Unpaired. Reload and enter the code again to re-pair.";
      };
    } else {
      pairStateRow.className = "dim";
      pairStateRow.textContent = "This device holds no pair token for this host. The host's own screen never needs one.";
    }
    const pairInfoRow = document.createElement("div");
    pairInfoRow.className = "dim";
    box.appendChild(pairInfoRow);
    fetch("/api/health").then((r) => r.ok ? r.json() : null).then((h) => {
      if (!h) return;
      pairInfoRow.textContent = "Host build " + (h.version || "?") + " - pairing required for other devices: " + (h.pairRequired ? "yes" : "no") + " - backups: format v" + (h.backupFormats || [1]).join(" + v");
    }).catch(() => {
      pairInfoRow.textContent = "";
    });
    const pairPolicyRow = document.createElement("div");
    box.appendChild(pairPolicyRow);
    const renderPolicy = (vo) => {
      pairPolicyRow.className = "findRow";
      pairPolicyRow.textContent = "New guests join as: " + (vo ? "VIEW-ONLY" : "editors") + " - tap to switch (host only)";
      pairPolicyRow.onclick = async () => {
        const d = await postJson(
          "/api/pair/policy",
          { viewOnly: !vo }
        );
        if (d && !d.error) renderPolicy(!!d.viewOnly);
      };
    };
    fetch("/api/pair/policy").then((r) => r.ok ? r.json() : null).then((d) => {
      if (d) renderPolicy(!!d.viewOnly);
    }).catch(() => {
    });
    const pairRevokeRow = document.createElement("div");
    pairRevokeRow.className = "findRow";
    pairRevokeRow.textContent = "Revoke all guests: every paired device must enter the code again (host only; tokens also expire on their own after 12 hours)";
    pairRevokeRow.onclick = async () => {
      const d = await postJson("/api/pair/revoke", {});
      pairRevokeRow.textContent = d && d.ok ? "All guests revoked. They will be asked for the code on their next request." : "Revoke failed: only the host can do this.";
    };
    box.appendChild(pairRevokeRow);
    await pairHeartbeat();
    if (!pairPeers.length) {
      const none2 = document.createElement("div");
      none2.className = "dim";
      none2.textContent = "No other devices yet. Open this same server on the other device and turn pair mode on there too.";
      box.appendChild(none2);
    }
    for (const p of pairPeers) {
      const row = document.createElement("div");
      row.className = "findRow";
      row.textContent = "\u{1F465} " + p.name + (p.file ? " - " + p.file + (p.dirty ? " (editing)" : "") : " - no file open");
      if (p.file) row.onclick = () => {
        $("todoPanel").classList.add("hidden");
        openFile(p.file);
      };
      box.appendChild(row);
    }
  }
  renderSupPairSection(box);
}
$("toolPair").onclick = openPair;
var syncPeer = "";
try {
  syncPeer = localStorage.getItem("ghostide-sync-peer") || "";
} catch (e) {
}
var syncSession = null;
function syncPeerBase() {
  let a = (syncPeer || "").trim();
  if (!a) return "";
  if (!/^https?:\/\//i.test(a)) a = "http://" + a;
  if (!/:\d+($|\/)/.test(a)) a = a.replace(/\/?$/, ":5173");
  return a.replace(/\/$/, "");
}
async function syncProxyJson(method, url, bodyObj) {
  const r = await fetch("/api/http", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      method,
      url,
      headers: { "Content-Type": "application/json" },
      body: bodyObj ? JSON.stringify(bodyObj) : void 0
    })
  });
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  if (d.status >= 400)
    throw new Error("peer answered " + d.status);
  return JSON.parse(d.body || "{}");
}
async function syncLocalHashes() {
  const r = await fetch("/api/sync/hashes");
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  return d;
}
function syncRow(box, text, onclick) {
  const row = document.createElement("div");
  row.className = "findRow";
  row.textContent = text;
  if (onclick) row.onclick = onclick;
  box.appendChild(row);
  return row;
}
function openSync() {
  hideTools();
  $("todoTitle").textContent = "LAN sync (conflict-safe)";
  const box = $("todoResults");
  box.textContent = "";
  $("todoPanel").classList.remove("hidden");
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = "Sync this workspace with a PC running GhostIDE in LAN mode, on the same WiFi. Nothing is overwritten blindly: you see the plan first, and any file that changed on BOTH sides since the last sync waits for your choice.";
  box.appendChild(head);
  syncRow(
    box,
    "\u270E PC address: " + (syncPeer || "(not set)"),
    () => {
      const v = prompt(
        "PC address, e.g. 192.168.1.20:",
        syncPeer
      );
      if (v && v.trim()) {
        syncPeer = v.trim();
        try {
          localStorage.setItem(
            "ghostide-sync-peer",
            syncPeer
          );
        } catch (e) {
        }
        openSync();
      }
    }
  );
  syncRow(
    box,
    "\u2B07 Plan a pull (PC \u2192 this device)",
    () => syncMakePlan("pull")
  );
  syncRow(
    box,
    "\u2B06 Plan a push (this device \u2192 PC)",
    () => syncMakePlan("push")
  );
  if (syncSession) syncRenderPlan(box);
}
async function syncMakePlan(direction) {
  const base = syncPeerBase();
  if (!base) {
    alert("Set the PC address first.");
    return;
  }
  const box = $("todoResults");
  syncRow(box, "Computing the plan\u2026");
  try {
    const local = await syncLocalHashes();
    const remote = await syncProxyJson(
      "GET",
      base + "/api/sync/hashes"
    );
    const localMap = syncHashMap(local.files);
    const remoteMap = syncHashMap(remote.files);
    const baseKey = syncBaseKey(
      base,
      local.workspace,
      remote.workspace
    );
    let baseMap = {};
    try {
      baseMap = JSON.parse(
        localStorage.getItem(baseKey) || "{}"
      );
    } catch (e) {
      baseMap = {};
    }
    syncSession = {
      direction,
      plan: syncPlanFor(
        direction,
        localMap,
        remoteMap,
        baseMap
      ),
      resolutions: {},
      localMap,
      remoteMap,
      localWs: local.workspace,
      remoteWs: remote.workspace,
      baseKey
    };
    openSync();
  } catch (e) {
    alert("Could not plan the sync: " + e.message + " - is the PC's GhostIDE running in LAN mode on the same WiFi?");
  }
}
function syncRenderPlan(box) {
  const s = syncSession;
  const sum = syncPlanSummary(s.plan);
  const dir = s.direction === "pull" ? "PC \u2192 this device" : "this device \u2192 PC";
  const head = document.createElement("div");
  head.className = "dim";
  head.textContent = "Plan (" + dir + "): " + sum.copy + " to copy, " + sum.skip + " unchanged, " + sum.conflict + " conflict(s), " + sum.destOnly + " only on the receiving side (left alone).";
  box.appendChild(head);
  for (const path of s.plan.conflict) {
    const r = s.resolutions[path];
    syncRow(
      box,
      "\u26A0 " + path + " - tap to choose: " + (r === "mine" ? "keep mine" : r === "theirs" ? "keep theirs" : r === "both" ? "keep both" : "UNDECIDED"),
      () => {
        const order = [
          void 0,
          "mine",
          "theirs",
          "both"
        ];
        const i = order.indexOf(s.resolutions[path]);
        const next = order[(i + 1) % order.length];
        if (next) s.resolutions[path] = next;
        else delete s.resolutions[path];
        openSync();
      }
    );
  }
  syncRow(box, "\u25B6 Execute the sync", () => syncExecute());
}
async function syncFetchRemoteFile(path) {
  const d = await syncProxyJson(
    "GET",
    syncPeerBase() + "/api/file?path=" + encodeURIComponent(path)
  );
  if (d.error) throw new Error(d.error);
  return d.content;
}
async function syncFetchLocalFile(path) {
  const r = await fetch("/api/file?path=" + encodeURIComponent(path));
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  return d.content;
}
async function syncWriteLocal(path, content) {
  const d = await postJson("/api/file", { path, content });
  if (d.error) throw new Error(d.error);
}
async function syncExecute() {
  const s = syncSession;
  if (!s) return;
  const acts = syncResolve(s.plan, s.resolutions);
  if (!syncAllResolved(acts)) {
    alert("Every conflict needs a choice first - tap each \u26A0 file to pick mine / theirs / both.");
    return;
  }
  const push = s.direction === "push";
  const srcMap = push ? s.localMap : s.remoteMap;
  const dstMap = push ? s.remoteMap : s.localMap;
  const date = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10).replace(/-/g, "");
  let applied = 0, guarded = 0, failed = 0;
  const toDest = [];
  const toSource = [];
  try {
    for (const a of acts) {
      if (a.action === "copy" || a.action === "mine" || a.action === "both") {
        const content = push ? await syncFetchLocalFile(a.path) : await syncFetchRemoteFile(a.path);
        toDest.push({
          path: a.path,
          content,
          guard: dstMap[a.path] || ""
        });
        if (a.action === "both") {
          const theirs = push ? await syncFetchRemoteFile(a.path) : await syncFetchLocalFile(a.path);
          toDest.push({
            path: syncConflictName(a.path, date),
            content: theirs,
            guard: ""
          });
          toSource.push({
            path: syncConflictName(a.path, date),
            content: theirs
          });
        }
      } else if (a.action === "theirs") {
        const content = push ? await syncFetchRemoteFile(a.path) : await syncFetchLocalFile(a.path);
        toSource.push({ path: a.path, content });
      }
    }
  } catch (e) {
    alert("Sync stopped while gathering files: " + e.message + " - nothing was written yet.");
    return;
  }
  if (push) {
    try {
      const files = toDest.map((f) => ({ path: f.path, content: f.content }));
      const guard = {};
      for (const f of toDest) guard[f.path] = f.guard;
      const d = await syncProxyJson(
        "POST",
        syncPeerBase() + "/api/sync/apply",
        { files, guard }
      );
      applied += d.applied || 0;
      guarded += (d.guarded || []).length;
    } catch (e) {
      failed += toDest.length;
    }
  } else {
    let nowMap = {};
    try {
      nowMap = syncHashMap(
        (await syncLocalHashes()).files
      );
    } catch (e) {
    }
    for (const f of toDest) {
      if ((nowMap[f.path] || "") !== f.guard) {
        guarded++;
        continue;
      }
      try {
        await syncWriteLocal(f.path, f.content);
        applied++;
      } catch (e) {
        failed++;
      }
    }
  }
  let srcNowMap = null;
  if (push) {
    try {
      srcNowMap = syncHashMap(
        (await syncLocalHashes()).files
      );
    } catch (e) {
      srcNowMap = {};
    }
  }
  for (const f of toSource) {
    try {
      if (push) {
        if ((srcNowMap[f.path] || "") !== (srcMap[f.path] || "")) {
          guarded++;
          continue;
        }
        await syncWriteLocal(f.path, f.content);
      } else {
        const d = await syncProxyJson(
          "POST",
          syncPeerBase() + "/api/sync/apply",
          {
            files: [{ path: f.path, content: f.content }],
            guard: { [f.path]: srcMap[f.path] || "" }
          }
        );
        if ((d.guarded || []).length) {
          guarded++;
          continue;
        }
      }
      applied++;
    } catch (e) {
      failed++;
    }
  }
  if (!guarded && !failed) {
    const next = syncNextBase(
      srcMap,
      dstMap,
      s.plan,
      acts,
      date
    );
    try {
      localStorage.setItem(
        s.baseKey,
        JSON.stringify(next)
      );
    } catch (e) {
    }
  }
  syncSession = null;
  loadFiles();
  alert("Sync done: " + applied + " file(s) written" + (guarded ? ", " + guarded + " held back (changed since the plan - re-plan to see them)" : "") + (failed ? ", " + failed + " failed" : "") + ". Reopen files to see pulled changes.");
  openSync();
}
$("toolSync").onclick = openSync;
var depSnapshotCache = null;
async function depLoadSnapshot() {
  if (depSnapshotCache) return depSnapshotCache;
  const r = await fetch("dep-snapshot.json");
  depSnapshotCache = await r.json();
  return depSnapshotCache;
}
function depHeadRow(box, text) {
  const d = document.createElement("div");
  d.className = "dim";
  d.textContent = text;
  box.appendChild(d);
  return d;
}
function depProjectName() {
  const t = $("wsPath") && $("wsPath").title || "";
  const parts = t.split("/").filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "this project";
}
async function openDepHealth() {
  hideTools();
  $("todoTitle").textContent = "Dependency health";
  const box = $("todoResults");
  box.textContent = "";
  $("todoPanel").classList.remove("hidden");
  depHeadRow(box, "Reading this project's manifests\u2026");
  try {
    const snap = await depLoadSnapshot();
    const lr = await fetch("/api/files");
    const ld = await lr.json();
    const root = (ld.files || []).filter((f) => f.type === "file" && DEP_MANIFESTS.indexOf(f.path) >= 0);
    const files = [];
    for (const f of root) {
      const r = await fetch("/api/file?path=" + encodeURIComponent(f.path));
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      files.push({
        file: f.path,
        text: d.content || ""
      });
    }
    depRenderScan(box, depScanProject(files, snap));
  } catch (e) {
    box.textContent = "";
    depHeadRow(box, "The scan could not run: " + e.message);
  }
}
function depRenderScan(box, scan) {
  box.textContent = "";
  depHeadRow(box, depScanHeaderText(scan));
  if (!scan.manifests.length) {
    depHeadRow(box, "No dependency manifests found at the workspace root (looked for " + DEP_MANIFESTS.join(", ") + "). Nothing to scan.");
    return;
  }
  syncRow(
    box,
    "\u{1F4CB} Copy report",
    () => depCopyReport(scan)
  );
  for (const man of scan.manifests) {
    depHeadRow(box, man.file);
    if (man.error) {
      depHeadRow(box, "Could not parse " + man.file + ": " + man.error + " - this file was skipped; the rest of the scan stands.");
      continue;
    }
    if (!man.deps.length) {
      depHeadRow(box, "No dependencies declared.");
      continue;
    }
    for (const dep of man.deps) {
      syncRow(
        box,
        depRowText(dep),
        dep.state === "flagged" ? () => depShowDetail(box, scan, dep) : null
      );
    }
  }
  if (scan.conflicts.length) {
    depHeadRow(box, "Conflicting entries");
    for (const cf of scan.conflicts)
      depHeadRow(box, cf.name + ": " + cf.constraints.map((x) => '"' + x + '"').join(" vs ") + " (" + cf.files.join(", ") + ")");
  }
  depHeadRow(box, "Summary: " + scan.counts.total + " dependencies - " + scan.counts.flagged + " in the snapshot, " + scan.counts.unpinned + " unpinned, " + scan.counts.unchecked + " with no snapshot entry, " + scan.counts.conflicts + " conflicting.");
}
function depShowDetail(box, scan, dep) {
  box.textContent = "";
  const pre = document.createElement("pre");
  pre.textContent = depDetailText(
    dep,
    scan.snapshotDate
  );
  box.appendChild(pre);
  syncRow(
    box,
    "\u2190 Back to the scan",
    () => depRenderScan(box, scan)
  );
}
async function depCopyReport(scan) {
  const text = depReportText(
    scan,
    depProjectName(),
    (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
  );
  try {
    await navigator.clipboard.writeText(text);
    alert("Report copied.");
  } catch (e) {
    const box = $("todoResults");
    box.textContent = "";
    const pre = document.createElement("pre");
    pre.textContent = text;
    box.appendChild(pre);
    syncRow(
      box,
      "\u2190 Back to the scan",
      () => depRenderScan(box, scan)
    );
  }
}
$("toolDepHealth").onclick = openDepHealth;
async function openBackup() {
  hideTools();
  $("todoTitle").textContent = "Encrypted backup";
  const box = $("todoResults");
  box.innerHTML = "";
  $("todoPanel").classList.remove("hidden");
  const note = document.createElement("div");
  note.className = "dim";
  note.textContent = "Backups are encrypted with a passphrase only you know (it is never saved). The .ghostbak file lands in the workspace's backups/ folder - move it somewhere safe (Drive, WebDAV, USB). Restore overwrites files with the same names.";
  box.appendChild(note);
  const mk = document.createElement("div");
  mk.className = "findRow";
  mk.textContent = "\u{1F510} Create encrypted backup\u2026";
  mk.onclick = async () => {
    const pw = prompt("Passphrase for this backup (at least 8 characters):");
    if (!pw) return;
    if (pw.length < 8) {
      alert("That passphrase is too short (8+ characters).");
      return;
    }
    const pw2 = prompt("Type the passphrase again:");
    if (pw2 !== pw) {
      alert("The passphrases did not match. Nothing made.");
      return;
    }
    const d = await postJson(
      "/api/backup/create",
      { passphrase: pw }
    );
    if (d.error) {
      alert(d.error);
      return;
    }
    addMsg("SYSTEM", "\u{1F510} Backup created: " + d.path + " (" + d.files + " files, " + Math.round(d.size / 1024) + " KB). Move it off this device to finish the job.");
    openBackup();
  };
  box.appendChild(mk);
  let files = [];
  try {
    const fr = await fetch("/api/files");
    const fd = await fr.json();
    files = (fd.files || []).map((f) => f.path).filter((p) => p.startsWith("backups/") && p.endsWith(".ghostbak"));
  } catch (e) {
  }
  if (!files.length) {
    const none2 = document.createElement("div");
    none2.className = "dim";
    none2.textContent = "No backups in this workspace yet. To restore one from elsewhere, put its .ghostbak file in the backups/ folder first.";
    box.appendChild(none2);
  }
  for (const p of files) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = "\u21A9 Restore " + p;
    row.onclick = async () => {
      const pw = prompt("Passphrase for this backup:");
      if (!pw) return;
      const ins = await postJson(
        "/api/backup/inspect",
        { path: p, passphrase: pw }
      );
      if (ins.error) {
        alert(ins.error);
        return;
      }
      const kb = Math.max(1, Math.round(ins.bytes / 1024));
      if (!confirm("Restore " + p + "?\nBackup from " + (ins.created || "unknown date") + (ins.appVersion ? " - made by GhostIDE " + ins.appVersion : "") + " - " + ins.files + " files, " + kb + " KB, format v" + ins.version + ". Files with the same names are overwritten.")) return;
      const d = await postJson(
        "/api/backup/restore",
        { path: p, passphrase: pw }
      );
      if (d.error) {
        alert(d.error);
        return;
      }
      addMsg("SYSTEM", "\u{1F510} Restored " + d.files + " files (" + d.bytes + " bytes) from " + p + ".");
      $("todoPanel").classList.add("hidden");
      await loadFiles();
    };
    box.appendChild(row);
  }
}
$("toolBackup").onclick = openBackup;
var PLUGIN_DIR = "plugins";
var plugins = [];
var pluginCommands = [];
var activePlugin = null;
var PLUGIN_CSS = "body{font-family:system-ui,sans-serif;background:#14161c;color:#e8eaf2;margin:10px;font-size:14px}h3{margin:4px 0 8px}h4{margin:12px 0 4px}table{border-collapse:collapse}td{padding:2px 10px 2px 0}.dim{color:#9aa0b4}pre{white-space:pre-wrap}";
var PLUGIN_SHIM = `
var __id = 0, __pending = {}, __handlers = {};
function __call(method, args) {
  return new Promise(function (resolve, reject) {
    var id = ++__id;
    __pending[id] = { resolve: resolve, reject: reject };
    parent.postMessage(
      { kind: "rpc", id: id, method: method, args: args || [] },
      "*");
  });
}
window.addEventListener("message", function (ev) {
  var m = ev.data || {};
  if (m.kind === "rpc-result") {
    var p = __pending[m.id];
    if (!p) return;
    delete __pending[m.id];
    if (m.ok) p.resolve(m.value);
    else p.reject(new Error(m.error || "plugin call failed"));
  } else if (m.kind === "action") {
    var h = __handlers[m.action];
    if (!h) return;
    Promise.resolve().then(h).catch(function (e) {
      __call("ui.notify",
        ["Plugin error: " + ((e && e.message) || e)]);
    });
  }
});
var ghost = {
  onAction: function (id, fn) { __handlers[id] = fn; },
  files: {
    list: function () { return __call("files.list"); },
    read: function (p) { return __call("files.read", [p]); },
    write: function (p, c) {
      return __call("files.write", [p, c]);
    }
  },
  editor: {
    current: function () { return __call("editor.current"); },
    selection: function () {
      return __call("editor.selection");
    },
    insert: function (t) {
      return __call("editor.insert", [t]);
    },
    open: function (p) { return __call("editor.open", [p]); }
  },
  ask: function (prompt) {
    return __call("ghost.ask", [prompt]);
  },
  ui: {
    show: function () { return __call("ui.show"); },
    hide: function () { return __call("ui.hide"); },
    notify: function (t) { return __call("ui.notify", [t]); }
  }
};
window.addEventListener("error", function (e) {
  __call("ui.notify", ["Plugin error: " + e.message]);
});
`;
var SAMPLE_PLUGINS = [
  {
    id: "word-count-pro",
    manifest: '{"actions":[{"id":"count","title":"Word count (pro)"}],"description":"Word, character and line counts with top words and reading time, for the current file or selection.","id":"word-count-pro","name":"Word Count Pro","version":"1.0.0"}',
    code: `// Word Count Pro - a GhostIDE sample plugin.
// Counts the current selection, or the whole open file,
// and shows a small report in the plugin panel.
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
}

ghost.onAction("count", async function () {
  var sel = await ghost.editor.selection();
  var cur = await ghost.editor.current();
  if (!cur) {
    await ghost.ui.notify("Open a file first.");
    return;
  }
  var usingSel = !!(sel && sel.trim());
  var text = usingSel ? sel : cur.content;
  var label = (usingSel ? "selection in " : "") + cur.path;
  var words = text.toLowerCase().match(/[a-z0-9']+/g) || [];
  var freq = {};
  words.forEach(function (w) { freq[w] = (freq[w] || 0) + 1; });
  var top = Object.keys(freq)
    .sort(function (a, b) { return freq[b] - freq[a]; })
    .slice(0, 5);
  var lines = text ? text.split("\\n").length : 0;
  var minutes = Math.max(1, Math.round(words.length / 200));
  var topRows = top.map(function (w) {
    return "<tr><td>" + esc(w) + "</td><td>" + freq[w]
      + "</td></tr>";
  }).join("");
  document.body.innerHTML =
    "<h3>Word Count Pro</h3>"
    + "<p class='dim'>" + esc(label) + "</p>"
    + "<table>"
    + "<tr><td>Words</td><td><b>" + words.length
    + "</b></td></tr>"
    + "<tr><td>Characters</td><td><b>" + text.length
    + "</b></td></tr>"
    + "<tr><td>Lines</td><td><b>" + lines + "</b></td></tr>"
    + "<tr><td>Reading time</td><td><b>~" + minutes
    + " min</b></td></tr>"
    + "</table>"
    + "<h4>Top words</h4><table>" + topRows + "</table>";
  await ghost.ui.show();
});
`
  },
  {
    id: "json-toolbox",
    manifest: '{"actions":[{"id":"format","title":"JSON: format"},{"id":"minify","title":"JSON: minify"},{"id":"validate","title":"JSON: validate"}],"description":"Format, minify and validate JSON in the current file or selection.","id":"json-toolbox","name":"JSON Toolbox","version":"1.0.0"}',
    code: `// JSON Toolbox - a GhostIDE sample plugin.
// Format, minify and validate the current selection,
// or the whole open file.
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
}

async function target() {
  var sel = await ghost.editor.selection();
  var cur = await ghost.editor.current();
  if (!cur) {
    await ghost.ui.notify("Open a JSON file first.");
    return null;
  }
  var usingSel = !!(sel && sel.trim());
  return {
    cur: cur,
    usingSel: usingSel,
    text: usingSel ? sel : cur.content,
  };
}

async function apply(t, newText) {
  if (t.usingSel) {
    await ghost.editor.insert(newText);
  } else {
    await ghost.files.write(t.cur.path, newText);
  }
}

ghost.onAction("format", async function () {
  var t = await target();
  if (!t) return;
  try {
    var v = JSON.parse(t.text);
    await apply(t, JSON.stringify(v, null, 2));
    await ghost.ui.notify("JSON formatted.");
  } catch (e) {
    await ghost.ui.notify("Invalid JSON: " + e.message);
  }
});

ghost.onAction("minify", async function () {
  var t = await target();
  if (!t) return;
  try {
    var v = JSON.parse(t.text);
    await apply(t, JSON.stringify(v));
    await ghost.ui.notify("JSON minified.");
  } catch (e) {
    await ghost.ui.notify("Invalid JSON: " + e.message);
  }
});

ghost.onAction("validate", async function () {
  var t = await target();
  if (!t) return;
  try {
    JSON.parse(t.text);
    document.body.innerHTML =
      "<h3>JSON Toolbox</h3><p>Valid JSON \u2713</p>"
      + "<p class='dim'>" + esc(t.cur.path) + "</p>";
  } catch (e) {
    document.body.innerHTML =
      "<h3>JSON Toolbox</h3><p>Invalid JSON:</p>"
      + "<pre>" + esc(e.message) + "</pre>"
      + "<p class='dim'>" + esc(t.cur.path) + "</p>";
  }
  await ghost.ui.show();
});
`
  }
];
function pluginsDisabled() {
  try {
    return JSON.parse(
      localStorage.getItem("ghostide-plugins-disabled") || "[]"
    );
  } catch (e) {
    return [];
  }
}
function setPluginDisabled(id, off) {
  const arr = pluginsDisabled().filter((x) => x !== id);
  if (off) arr.push(id);
  localStorage.setItem(
    "ghostide-plugins-disabled",
    JSON.stringify(arr)
  );
}
async function discoverPlugins() {
  const host = $("pluginFrameHost");
  host.innerHTML = "";
  plugins = [];
  pluginCommands = [];
  activePlugin = null;
  $("pluginPanel").classList.add("hidden");
  let paths = [];
  try {
    const fr = await fetch("/api/files");
    const fd = await fr.json();
    paths = (fd.files || []).map((f) => f.path);
  } catch (e) {
    renderPluginTools();
    return;
  }
  const dirs = [];
  for (const p of paths) {
    const m = p.match(
      /^plugins\/([^/]+)\/plugin\.json$/
    );
    if (m && !dirs.includes(m[1])) dirs.push(m[1]);
  }
  const disabled = pluginsDisabled();
  for (const dir of dirs) {
    try {
      const base = PLUGIN_DIR + "/" + dir;
      const mj = await (await fetch("/api/file?path=" + encodeURIComponent(base + "/plugin.json"))).json();
      if (mj.error) continue;
      const man = JSON.parse(mj.content);
      const jj = await (await fetch("/api/file?path=" + encodeURIComponent(base + "/plugin.js"))).json();
      if (jj.error) continue;
      const id = man.id || dir;
      plugins.push({
        id,
        name: man.name || id,
        version: man.version || "",
        description: man.description || "",
        actions: Array.isArray(man.actions) ? man.actions : [],
        dir: base,
        js: jj.content,
        enabled: !disabled.includes(id),
        frame: null
      });
    } catch (e) {
    }
  }
  for (const p of plugins) if (p.enabled) makePluginFrame(p);
  renderPluginTools();
}
function makePluginFrame(p) {
  const f = document.createElement("iframe");
  f.className = "pluginFrame";
  f.setAttribute("sandbox", "allow-scripts");
  f.style.display = "none";
  f.srcdoc = "<!doctype html><html><head><meta charset='utf-8'><style>" + PLUGIN_CSS + "</style></head><body><script>" + PLUGIN_SHIM + "<\/script><script>" + p.js + "<\/script></body></html>";
  $("pluginFrameHost").appendChild(f);
  p.frame = f;
}
window.addEventListener("message", async (ev) => {
  const p = plugins.find((x) => x.frame && x.frame.contentWindow === ev.source);
  if (!p) return;
  const m = ev.data || {};
  if (m.kind !== "rpc") return;
  try {
    const value = await pluginRpc(p, m.method, m.args || []);
    ev.source.postMessage({
      kind: "rpc-result",
      id: m.id,
      ok: true,
      value: value === void 0 ? null : value
    }, "*");
  } catch (e) {
    ev.source.postMessage({
      kind: "rpc-result",
      id: m.id,
      ok: false,
      error: String(e && e.message || e)
    }, "*");
  }
});
async function pluginRpc(p, method, args) {
  switch (method) {
    case "files.list": {
      const fr = await fetch("/api/files");
      const fd = await fr.json();
      return (fd.files || []).map((f) => f.path);
    }
    case "files.read": {
      const r = await fetch("/api/file?path=" + encodeURIComponent(args[0]));
      const d = await r.json();
      if (d.error) throw new Error(d.error);
      return d.content;
    }
    case "files.write": {
      const d = await postJson(
        "/api/file",
        { path: args[0], content: args[1] }
      );
      if (d.error) throw new Error(d.error);
      if (args[0] === currentFile) {
        if (dirty) throw new Error(
          "the open file has unsaved changes - save it first"
        );
        accepting = true;
        view.dispatch({ changes: {
          from: 0,
          to: view.state.doc.length,
          insert: args[1]
        } });
        accepting = false;
      }
      return true;
    }
    case "editor.current": {
      if (!currentFile) throw new Error("no file is open");
      return {
        path: currentFile,
        content: view.state.doc.toString()
      };
    }
    case "editor.selection": {
      const sel = view.state.selection.main;
      return view.state.doc.sliceString(sel.from, sel.to);
    }
    case "editor.insert": {
      const sel = view.state.selection.main;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert: args[0] },
        selection: { anchor: sel.from + args[0].length }
      });
      view.focus();
      return true;
    }
    case "editor.open": {
      await openFile(args[0]);
      return true;
    }
    case "ghost.ask": {
      return await collectChat(
        [{ role: "user", content: args[0] }],
        1024
      );
    }
    case "ui.show": {
      showPluginPanel(p);
      return true;
    }
    case "ui.hide": {
      $("pluginPanel").classList.add("hidden");
      return true;
    }
    case "ui.notify": {
      addMsg("SYSTEM", "\u{1F50C} " + p.name + ": " + args[0]);
      return true;
    }
  }
  throw new Error("unknown plugin method: " + method);
}
function showPluginPanel(p) {
  activePlugin = p;
  $("pluginPanelTitle").textContent = "\u{1F50C} " + p.name;
  for (const x of plugins) {
    if (x.frame)
      x.frame.style.display = x === p ? "block" : "none";
  }
  $("pluginPanel").classList.remove("hidden");
}
$("pluginPanelClose").onclick = () => $("pluginPanel").classList.add("hidden");
function runPluginAction(p, actionId) {
  if (!p.frame) makePluginFrame(p);
  if (p.frame.contentWindow)
    p.frame.contentWindow.postMessage(
      { kind: "action", action: actionId },
      "*"
    );
}
function renderPluginTools() {
  const grid = $("toolPlugins");
  grid.innerHTML = "";
  pluginCommands = [];
  for (const p of plugins) {
    if (!p.enabled) continue;
    for (const a of p.actions) {
      const b = document.createElement("button");
      b.textContent = "\u{1F50C} " + (a.title || a.id);
      b.onclick = () => {
        hideTools();
        runPluginAction(p, a.id);
      };
      grid.appendChild(b);
      pluginCommands.push({
        title: (a.title || a.id) + " (" + p.name + ")",
        run: () => runPluginAction(p, a.id)
      });
    }
  }
  if (!grid.children.length)
    grid.innerHTML = '<span class="dim">No plugins yet. Manage plugins\u2026 installs the samples.</span>';
}
async function openPlugins() {
  hideTools();
  $("todoTitle").textContent = "Plugins";
  const box = $("todoResults");
  box.innerHTML = '<div class="dim">Scanning ' + PLUGIN_DIR + "/ \u2026</div>";
  $("todoPanel").classList.remove("hidden");
  await discoverPlugins();
  box.innerHTML = "";
  const note = document.createElement("div");
  note.className = "dim";
  note.textContent = "Plugins live in " + PLUGIN_DIR + "/<name>/ as plugin.json + plugin.js and run in a sandbox with only the GhostIDE API. Remove deletes the folder for good.";
  box.appendChild(note);
  for (const p of plugins) {
    const row = document.createElement("div");
    row.className = "findRow";
    const label = document.createElement("span");
    label.textContent = "\u{1F50C} " + p.name + (p.version ? " v" + p.version : "") + (p.enabled ? "" : " (disabled)") + (p.description ? " - " + p.description : "");
    row.appendChild(label);
    const tgl = document.createElement("button");
    tgl.textContent = p.enabled ? "Disable" : "Enable";
    tgl.onclick = async (ev) => {
      ev.stopPropagation();
      setPluginDisabled(p.id, p.enabled);
      await openPlugins();
    };
    row.appendChild(tgl);
    const rm = document.createElement("button");
    rm.textContent = "Remove";
    rm.onclick = async (ev) => {
      ev.stopPropagation();
      if (!confirm("Remove plugin " + p.name + "? Its folder is deleted.")) return;
      const d = await postJson(
        "/api/file/delete",
        { path: p.dir }
      );
      if (d.error) {
        alert(d.error);
        return;
      }
      setPluginDisabled(p.id, false);
      await openPlugins();
    };
    row.appendChild(rm);
    box.appendChild(row);
  }
  const inst = document.createElement("div");
  inst.className = "findRow";
  inst.textContent = "\u2B07 Install the sample plugins (Word Count Pro, JSON Toolbox)";
  inst.onclick = async () => {
    for (const s of SAMPLE_PLUGINS) {
      let d = await postJson("/api/file", {
        path: PLUGIN_DIR + "/" + s.id + "/plugin.json",
        content: s.manifest
      });
      if (d.error) {
        alert(d.error);
        return;
      }
      d = await postJson("/api/file", {
        path: PLUGIN_DIR + "/" + s.id + "/plugin.js",
        content: s.code
      });
      if (d.error) {
        alert(d.error);
        return;
      }
    }
    await openPlugins();
    addMsg("SYSTEM", "\u{1F50C} Sample plugins installed. Their actions are in Tools, Plugins.");
  };
  box.appendChild(inst);
  const rs = document.createElement("div");
  rs.className = "findRow";
  rs.textContent = "\u21BB Rescan plugin folder";
  rs.onclick = () => openPlugins();
  box.appendChild(rs);
}
$("toolPluginsManage").onclick = openPlugins;
var TEMPLATES = [
  {
    id: "python-cli",
    label: "Python CLI",
    blurb: "argparse skeleton that runs today",
    main: "main.py",
    starter: "This is {{name}}, a new Python CLI. Read main.py, then suggest the first real feature to build and start on it.",
    files: [
      ["main.py", `#!/usr/bin/env python3
"""{{name}} - a command-line tool.

Run: python3 main.py --help
"""
import argparse


def main():
    ap = argparse.ArgumentParser(prog="{{name}}")
    ap.add_argument("name", nargs="?", default="world",
                    help="who to greet")
    ap.add_argument("--shout", action="store_true",
                    help="say it loudly")
    args = ap.parse_args()
    msg = "hello, " + args.name
    print(msg.upper() if args.shout else msg)


if __name__ == "__main__":
    main()
`],
      ["README.md", `# {{name}}

A Python command-line tool.

Run it:

    python3 main.py your-name
    python3 main.py your-name --shout
`]
    ]
  },
  {
    id: "python-lib",
    label: "Python library + tests",
    blurb: "package layout with a passing test suite",
    main: "{{pkg}}/core.py",
    starter: "This is {{name}}, a new Python library. The package is in {{pkg}}/ with tests in tests/. Suggest a first useful function to add, with tests.",
    files: [
      ["{{pkg}}/__init__.py", `"""{{name}} package."""

from .core import greet

__all__ = ["greet"]
`],
      ["{{pkg}}/core.py", `"""Core logic for {{name}}."""


def greet(name):
    return "hello, " + name
`],
      ["tests/test_core.py", `import os
import sys

sys.path.insert(
    0, os.path.join(os.path.dirname(__file__), ".."))

from {{pkg}}.core import greet


def test_greet():
    assert greet("ghost") == "hello, ghost"


def test_greet_empty():
    assert greet("") == "hello, "
`],
      ["README.md", `# {{name}}

A Python library. Run its tests from the project folder
with GhostIDE's test runner (or any test runner you like).
`]
    ]
  },
  {
    id: "static-site",
    label: "Static site",
    blurb: "one-page site skeleton (the studio pattern)",
    main: "index.html",
    starter: "This is {{name}}, a new static site. Read index.html and style.css, then help me write the real copy for the 'What we do' section.",
    files: [
      ["index.html", `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{name}}</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<header>
  <h1>{{name}}</h1>
  <p>Your tagline goes here.</p>
</header>
<main>
  <section>
    <h2>What we do</h2>
    <p>Describe the offer in two honest sentences.</p>
  </section>
  <section>
    <h2>Contact</h2>
    <p>Phone: <a href="tel:">(555) 000-0000</a></p>
  </section>
</main>
<footer><small>&copy; {{year}} {{name}}</small></footer>
</body>
</html>
`],
      ["style.css", `body {
  font-family: system-ui, sans-serif;
  margin: 0 auto; max-width: 44rem; padding: 1rem;
  line-height: 1.55; color: #1c1e24; background: #fafafc;
}
header { padding: 2rem 0 1rem; }
h1 { margin: 0 0 .25rem; }
section { margin: 1.5rem 0; }
footer { margin-top: 3rem; color: #666; }
a { color: #5b4bc4; }
`],
      ["README.md", `# {{name}}

A static one-page site. Open index.html in a browser, or
use GhostIDE's Preview on the desktop build.
`]
    ]
  },
  {
    id: "node-cli",
    label: "Node CLI",
    blurb: "dependency-free Node tool (ES modules)",
    main: "index.mjs",
    starter: "This is {{name}}, a new Node CLI with no dependencies. Read index.mjs, then suggest the first real feature to build.",
    files: [
      ["index.mjs", `#!/usr/bin/env node
// {{name}} - a dependency-free Node CLI.
const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("-")) || "world";
const shout = args.includes("--shout");
const msg = "hello, " + name;
console.log(shout ? msg.toUpperCase() : msg);
`],
      ["package.json", `{
  "name": "{{name}}",
  "version": "0.1.0",
  "type": "module",
  "bin": { "{{name}}": "./index.mjs" },
  "scripts": { "start": "node index.mjs" }
}
`],
      ["README.md", `# {{name}}

A dependency-free Node CLI.

    node index.mjs your-name --shout
`]
    ]
  },
  {
    id: "gguf-tool",
    label: "GGUF tool script",
    blurb: "Python script that talks to your local model",
    main: "gguf_tool.py",
    starter: "This is {{name}}, a small tool that talks to a local llama.cpp server. Read gguf_tool.py and suggest one improvement.",
    files: [
      ["gguf_tool.py", `#!/usr/bin/env python3
"""{{name}} - ask the local model a question.

Needs a llama.cpp server on 127.0.0.1:8080 (GhostIDE's
desktop model, or any llama-server):
    python3 gguf_tool.py "your question"
"""
import json
import sys
import urllib.request

URL = "http://127.0.0.1:8080/v1/chat/completions"


def ask(prompt):
    body = json.dumps({
        "model": "local",
        "messages": [
            {"role": "system",
             "content": "You are helpful and brief."},
            {"role": "user", "content": prompt},
        ],
        "max_tokens": 512,
    }).encode()
    req = urllib.request.Request(
        URL, data=body,
        headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        data = json.load(r)
    return data["choices"][0]["message"]["content"]


if __name__ == "__main__":
    q = " ".join(sys.argv[1:]) or "Say hello in one line."
    print(ask(q))
`],
      ["README.md", `# {{name}}

Ask your local model a question from the command line.
Start a llama.cpp server first (GhostIDE's desktop model
works), then:

    python3 gguf_tool.py "explain recursion simply"
`]
    ]
  },
  {
    id: "blank",
    label: "Blank",
    blurb: "just a README and a starter prompt",
    main: "README.md",
    starter: "This is {{name}}, a blank project. Ask me what I want to build, then help me plan the first files.",
    files: [
      ["README.md", `# {{name}}

A fresh project. Ask Ghost where to start, or just start.
`]
    ]
  }
];
function openTemplates() {
  hideTools();
  $("todoTitle").textContent = "New project from template";
  const box = $("todoResults");
  box.innerHTML = "";
  $("todoPanel").classList.remove("hidden");
  for (const t of TEMPLATES) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = "\u{1F4C1} " + t.label + " - " + t.blurb;
    row.onclick = () => createFromTemplate(t);
    box.appendChild(row);
  }
  for (const t of userTemplates()) {
    const row = document.createElement("div");
    row.className = "findRow";
    row.textContent = "\u{1F4DA} " + t.label + " - " + t.blurb + " (from the registry)";
    row.onclick = () => createFromTemplate(t);
    box.appendChild(row);
  }
}
async function createFromTemplate(t) {
  let name = prompt("Project name (letters, numbers, dashes):", t.id);
  if (!name) return;
  name = name.trim().toLowerCase().replace(/[^a-z0-9-_]+/g, "-").replace(/^-+|-+$/g, "");
  if (!name) {
    alert("That name has no usable characters in it.");
    return;
  }
  try {
    const fr = await fetch("/api/files");
    const fd = await fr.json();
    const clash = (fd.files || []).some((f) => (f.path || "").startsWith(name + "/"));
    if (clash) {
      alert("A folder named " + name + " already has files here. Pick another name.");
      return;
    }
  } catch (e) {
  }
  const pkg = name.replace(/-/g, "_");
  const subst = (s) => s.split("{{name}}").join(name).split("{{pkg}}").join(pkg).split("{{year}}").join(String((/* @__PURE__ */ new Date()).getFullYear()));
  for (const [rel, content] of t.files) {
    const d = await postJson("/api/file", {
      path: name + "/" + subst(rel),
      content: subst(content)
    });
    if (d.error) {
      alert("Could not create " + rel + ": " + d.error);
      return;
    }
  }
  await loadFiles();
  $("todoPanel").classList.add("hidden");
  await openFile(name + "/" + subst(t.main));
  $("chatText").value = subst(t.starter);
  addMsg("SYSTEM", "\u{1F4C1} Created " + name + " from the " + t.label + " template. Its starter prompt is in the chat box - edit it or just press Send.");
}
$("toolTemplates").onclick = openTemplates;
loadFiles();
refreshWsLabel();
discoverPlugins();
pairInit();
window.__ghostBooted = true;
if (window.__ghostErrs && window.__ghostErrs.length && typeof __ghostShowErrs === "function") __ghostShowErrs();
export {
  cardProgress,
  cloneRequestBody,
  conflictSegIndices,
  gitAccountsBridge,
  nextConflictSeg,
  repoNameFromUrl,
  validRemoteUrl
};
