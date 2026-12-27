import Callbacks from "../classes/Callbacks";
import Header from "../General/Header";
import UI from "../General/UI";
import { g, Conf, E, d } from "../globals/globals";
import $ from "../platform/$";
import QuoteThreading from "../Quotelinks/QuoteThreading";

/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * DS104: Avoid inline assignments
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
let pruneThread, pruneContainer, pruneSummary, pruneActive;
let prunePosition = 0, prunedCount = 0, prunedFiles = 0;
let replyTotal = 0, replyFileTotal = 0;

const excessReplies = () => Math.max(replyTotal - +Conf['Max Replies'], 0);

function setPruningEnabled() {
  const other = QuoteThreading.input;
  if (this.checked && other?.checked) {
    other.checked = false;
    $.event('change', null, other);
  }
  pruneActive = this.checked;
}

function onPruneThreadUpdate(e) {
  if (!e.detail[404]) {
    for (const fullID of e.detail.newPosts) {
      replyTotal++;
      if (g.posts.get(fullID).file) replyFileTotal++;
    }
  }
  updatePruning();
}

function updatePruning() {
  let boardTop, node, post;
  const oldCount = prunedCount;
  const targetCount = pruneActive ? excessReplies() : 0;

  // Record position from bottom of document
  const oldPos = d.body.clientHeight - window.scrollY;

  const {posts} = pruneThread;

  if (prunedCount < targetCount) {
    while ((prunedCount < targetCount) && (prunePosition < posts.keys.length)) {
      post = posts.get(posts.keys[prunePosition++]);
      if (post.isReply && !post.isFetchedQuote) {
        while ((node = pruneSummary.nextSibling) && (node !== post.nodes.root)) { $.add(pruneContainer, node); }
        $.add(pruneContainer, post.nodes.root);
        prunedCount++;
        if (post.file) prunedFiles++;
      }
    }

  } else if (prunedCount > targetCount) {
    const frag = $.frag();
    while ((prunedCount > targetCount) && (prunePosition > 0)) {
      post = posts.get(posts.keys[--prunePosition]);
      if (post.isReply && !post.isFetchedQuote) {
        while ((node = pruneContainer.lastChild) && (node !== post.nodes.root)) { $.prepend(frag, node); }
        $.prepend(frag, post.nodes.root);
        prunedCount--;
        if (post.file) prunedFiles--;
      }
    }
    $.after(pruneSummary, frag);
    $.event('PostsInserted', null, pruneSummary.parentNode);
  }

  pruneSummary.textContent = pruneActive
    ? g.SITE.Build.summaryText('+', prunedCount, prunedFiles)
    : g.SITE.Build.summaryText('-', replyTotal, replyFileTotal);
  pruneSummary.hidden = replyTotal <= +Conf['Max Replies'];

  // Maintain position in thread when posts are added/removed above
  if ((oldCount !== targetCount) && ((boardTop = Header.getTopOf($('.board'))) < 0))
    window.scrollBy(0, Math.max(d.body.clientHeight - oldPos, window.scrollY + boardTop) - window.scrollY);
}

const ReplyPruning = {
  init() {
    if ((g.VIEW !== 'thread') || !Conf['Reply Pruning']) return;

    pruneContainer = $.frag();

    pruneSummary = $.el('span', {
      hidden:    true,
      className: 'summary'
    });
    pruneSummary.style.cursor = 'pointer';
    $.on(pruneSummary, 'click', () => {
      this.inputs.enabled.checked = !this.inputs.enabled.checked;
      $.event('change', null, this.inputs.enabled);
    });

    const label = UI.checkbox('Prune Replies', 'Show Last', Conf['Prune All Threads']);
    const el = $.el('span',
      {title: 'Maximum number of replies to show.'},
      {innerHTML: " <input type=\"number\" name=\"Max Replies\" min=\"0\" step=\"1\" value=\"" + E(Conf["Max Replies"]) + "\" class=\"field\">"});
    $.prepend(el, label);

    this.inputs = {
      enabled: label.firstElementChild,
      replies: el.lastElementChild
    };

    setPruningEnabled.call(this.inputs.enabled);
    $.on(this.inputs.enabled, 'change', setPruningEnabled);
    $.on(this.inputs.replies, 'change', $.cb.value);

    Header.menu.addEntry({ el, order: 190 });

    Callbacks.Thread.push({
      name: 'Reply Pruning',
      cb:   this.node
    });
  },

  node() {
    pruneThread = this;

    if (this.isSticky) {
      pruneActive = ReplyPruning.inputs.enabled.checked = true;
      if (QuoteThreading.input)
        // Disable Quote Threading for this thread but don't save the setting.
        Conf['Thread Quotes'] = QuoteThreading.input.checked = false;
    }

    this.posts.forEach((post) => {
      if (post.isReply) {
        replyTotal++;
        if (post.file) replyFileTotal++;
      }
    });

    // If we're linked to a post that we would hide, don't hide the posts in the first place.
    const linked = this.posts.keys.indexOf(location.hash.slice(2));
    if (pruneActive && /^#p\d+$/.test(location.hash) && (1 <= linked && linked < 1 + excessReplies()))
      pruneActive = ReplyPruning.inputs.enabled.checked = false;

    $.after(this.OP.nodes.root, pruneSummary);

    $.on(ReplyPruning.inputs.enabled, 'change', updatePruning);
    $.on(ReplyPruning.inputs.replies, 'change', updatePruning);
    $.on(d, 'ThreadUpdate', onPruneThreadUpdate);

    updatePruning();
  }
};
export default ReplyPruning;
