import Callbacks from "../classes/Callbacks";
import DataBoard from "../classes/DataBoard";
import type Post from "../classes/Post";
import BoardConfig from "../General/BoardConfig";
import Get from "../General/Get";
import UI from "../General/UI";
import { g, Conf, doc } from "../globals/globals";
import Menu from "../Menu/Menu";
import $ from "../platform/$";
import { dict } from "../platform/helpers";
import Recursive from "./Recursive";
import { makeToggleButton, addReasons } from "./stubHelpers";

/** Used in DataBoards data */
interface HideOptions {
  thisPost?: boolean;
  makeStub: boolean;
  hideRecursively: boolean;
  byId?: boolean;
};

let hiddenPostsDB: DataBoard;
/** poster Ids to filter */
let posterIdDB: DataBoard;
let menuPost: Post;

function saveHiddenState(
  post: Post,
  isHiding: boolean,
  thisPost?: boolean,
  makeStub?: boolean,
  hideRecursively?: boolean,
  byId?: boolean
) {
  const data = {
    boardID:  post.board.ID,
    threadID: post.thread.ID,
    postID:   post.ID
  };
  if (isHiding) {
    data.val = {
      thisPost: thisPost !== false, // undefined -> true
      makeStub,
      hideRecursively,
      byId
    } satisfies HideOptions;
    hiddenPostsDB.set(data);
  } else {
    hiddenPostsDB.delete(data);
  }
}

const getHiddenData = (post: Post) =>
  hiddenPostsDB.get({boardID: post.board.ID, threadID: post.thread.ID, postID: post.ID});

function togglePost() {
  const post: Post = Get.postFromNode(this);
  post.isHidden ? showPost(post)
    : hidePost(post, undefined, undefined, 'Hidden manually');
  saveHiddenState(post, post.isHidden);
}

function hidePost(
  post: Post,
  makeStub: boolean = Conf.Stubs,
  hideRecursively: boolean = Conf['Recursive Hiding'],
  reason?: string
) {
  if (post.isHidden) return;
  post.isHidden = true;

  if (hideRecursively) hidePostReplies(post, makeStub);

  for (const quotelink of Get.allQuotelinksLinkingTo(post))
    $.addClass(quotelink, 'filtered');

  if (!makeStub) {
    post.nodes.root.hidden = true;
    return;
  }

  post.nodes.stub = $.el('div', { className: 'stub' });
  const a = makeToggleButton('show', 'reply', togglePost);
  $.add(a, $.el('span', { className: 'stub-name', textContent: post.info.nameBlock}));
  addReasons(post.nodes.stub, a, post.filterResults?.reasons, reason);
  $.add(post.nodes.stub, a);
  if (Conf.Menu) $.add(post.nodes.stub, Menu.makeButton(post));
  $.prepend(post.nodes.root, post.nodes.stub);
}

function hidePostReplies(post: Post, makeStub: boolean) {
  Recursive.applyAndAdd(hidePost, post, makeStub, true, `Hidden recursively from ${post.ID}`);
}

function showPost(post: Post, showRecursively: boolean = Conf['Recursive Hiding']) {
  if (post.nodes.stub) {
    $.rm(post.nodes.stub);
    delete post.nodes.stub;
  } else {
    post.nodes.root.hidden = false;
  }
  post.isHidden = false;
  if (showRecursively) {
    Recursive.apply(showPost, post, true);
    Recursive.rm(hidePost, post);
  }
  for (const quotelink of Get.allQuotelinksLinkingTo(post))
    $.rmClass(quotelink, 'filtered');
}

function menuHidePost() {
  const parent   = this.parentNode;
  const thisPost = $('input[name=thisPost]', parent).checked;
  const replies  = $('input[name=replies]',  parent).checked;
  const makeStub = $('input[name=makeStub]', parent).checked;
  const byId     = $('input[name=byId]', parent)?.checked;
  const post     = menuPost;

  if (!thisPost && !replies && !byId) return;

  if (thisPost) hidePost(post, makeStub, replies, 'Hidden manually');
  else if (replies) hidePostReplies(post, makeStub);
  if (byId) {
    const msg = `Hidden because of poster ID ${post.info.uniqueID}`;
    g.posts.forEach((p) => {
      if (p.info.uniqueID === post.info.uniqueID && p !== post) {
        hidePost(p, makeStub, replies, msg);
        saveHiddenState(p, true, thisPost, makeStub, replies, byId);
      }
    });
    const data: Record<string, HideOptions> = posterIdDB.get(
      { boardID: post.boardID, threadID: post.threadID, defaultValue: dict() }
    );
    if (!(post.info.uniqueID in data)) {
      data[post.info.uniqueID] = { makeStub, hideRecursively: replies };
      posterIdDB.set({ boardID: post.boardID, threadID: post.threadID, val: data });
    }
  }

  saveHiddenState(post, true, thisPost, makeStub, replies, byId);
  $.event('CloseMenu');
}

function menuShowPost() {
  const parent   = this.parentNode;
  const thisPost = $('input[name=thisPost]', parent).checked;
  const replies  = $('input[name=replies]',  parent).checked;
  const byId     = $('input[name=byId]', parent)?.checked;
  const post     = menuPost;
  const { boardID, threadID } = post;

  if (!thisPost && !replies && !byId) return;

  if (thisPost) {
    showPost(post, replies);
  } else if (replies) {
    Recursive.apply(showPost, post, true);
    Recursive.rm(hidePost, post);
  }
  if (byId) {
    g.posts.forEach((p) => {
      if (p.info.uniqueID === post.info.uniqueID && p !== post) {
        showPost(p, replies);
        const data = getHiddenData(p);
        // p is now shown; only its replies may still need hiding
        if (data) saveHiddenState(p, !replies, false, data.makeStub, !replies, byId);
      }
    });
    const byIdState: Record<string, HideOptions> = posterIdDB.get({ boardID, threadID });
    if (byIdState && post.info.uniqueID in byIdState) {
      delete byIdState[post.info.uniqueID];
      posterIdDB.set({ boardID, threadID, val: byIdState });
    }
  }

  const data = getHiddenData(post);
  if (data) saveHiddenState(post, !thisPost || !replies, !thisPost, data.makeStub, !replies, byId);
  $.event('CloseMenu');
}

function menuHideStubPost() {
  const post = menuPost;
  const data = getHiddenData(post);
  if (data) {
    showPost(post, data.hideRecursively);
    hidePost(post, false, data.hideRecursively);
    saveHiddenState(post, true, true, false, data.hideRecursively, data.byId);
  }
  $.event('CloseMenu');
}

const PostHiding = {
  init() {
    if (!['index', 'thread'].includes(g.VIEW) || (!Conf['Reply Hiding Buttons'] && !(Conf.Menu && Conf['Reply Hiding Link']))) return;

    if (Conf['Reply Hiding Buttons']) $.addClass(doc, "reply-hide");

    hiddenPostsDB = new DataBoard('hiddenPosts');
    posterIdDB = new DataBoard('hiddenPosterIds');
    Callbacks.Post.push({
      name: 'Reply Hiding',
      cb:   this.node
    });
  },

  isHidden: (boardID, threadID, postID) => !!hiddenPostsDB?.get({boardID, threadID, postID}),

  node(this: Post) {
    if (!this.isReply || this.isClone || this.isFetchedQuote) return;

    let data: HideOptions = getHiddenData(this);
    if (!data && this.info.uniqueID) {
      const hiddenPosterIds: Record<string, HideOptions> = posterIdDB.get(
        { boardID: this.board.ID, threadID: this.thread.ID }
      );
      if (hiddenPosterIds && this.info.uniqueID in hiddenPosterIds) {
        data = hiddenPosterIds[this.info.uniqueID];
        // thisPost is only on the first hidden posts, it shouldn't apply when hiding on poster ID
        data.thisPost = true;
      }
    }

    if (data) {
      data.thisPost
        ? hidePost(this, data.makeStub, data.hideRecursively, 'Hidden manually')
        : hidePostReplies(this, data.makeStub);
    }

    if (!Conf['Reply Hiding Buttons']) return;

    const button = makeToggleButton('hide', 'reply', togglePost);
    const sa = g.SITE.selectors.sideArrows;
    if (sa) {
      const sideArrows = $(sa, this.nodes.root);
      $.replace(sideArrows.firstChild, button);
      sideArrows.className = 'replacedSideArrows';
    } else {
      $.prepend(this.nodes.info, button);
    }
  },

  menu: {
    async init() {
      if (!['index', 'thread'].includes(g.VIEW) || !Conf.Menu || !Conf['Reply Hiding Link']) return;

      await new Promise(res => BoardConfig.ready(res));

      // Hide
      const applyHide = $.el('a', {
        textContent: 'Apply',
        href: 'javascript:;'
      });
      $.on(applyHide, 'click', menuHidePost);

      const hideOptions = [
        { el: applyHide },
        { el: UI.checkbox('thisPost', 'This post', true) },
        { el: UI.checkbox('replies', 'Hide replies', Conf['Recursive Hiding']) },
        { el: UI.checkbox('makeStub', 'Make stub', Conf.Stubs) },
      ];
      if (g.BOARD.config.user_ids) hideOptions.push({ el: UI.checkbox('byId', 'By poster id', false) });

      Menu.menu.addEntry({
        el: $.el('div', {
          className: 'hide-reply-link',
          textContent: 'Hide'
        }),
        order: 20,
        open(post) {
          if (!post.isReply || post.isClone || post.isHidden) return false;
          menuPost = post;
          return true;
        },
        subEntries: hideOptions
      });

      // Show
      const applyShow = $.el('a', {
        textContent: 'Apply',
        href: 'javascript:;'
      });
      $.on(applyShow, 'click', menuShowPost);

      const thisPost = UI.checkbox('thisPost', 'This post',    false);
      const replies  = UI.checkbox('replies',  'Show replies', false);
      const hideStubLink = $.el('a', {
        textContent: 'Hide stub',
        href: 'javascript:;'
      });
      $.on(hideStubLink, 'click', menuHideStubPost);

      const showOptions = [
        { el: applyShow },
        { el: thisPost },
        { el: replies },
      ];
      let byId: HTMLElement;
      if (g.BOARD.config.user_ids) {
        byId = UI.checkbox('byId', 'By poster id', false);
        showOptions.push({ el: byId });
      }

      Menu.menu.addEntry({
        el: $.el('div', {
          className: 'show-reply-link',
          textContent: 'Show'
        }),
        order: 20,
        open(post: Post) {
          if (!post.isReply || post.isClone || !post.isHidden) return false;
          const data = getHiddenData(post);
          if (!data) return false;

          menuPost = post;
          thisPost.firstChild.checked = post.isHidden;
          replies.firstChild.checked = data.hideRecursively ?? Conf['Recursive Hiding'];
          if (byId) byId.firstChild.checked = data.byId;
          return true;
        },
        subEntries: showOptions
      });

      Menu.menu.addEntry({
        el: hideStubLink,
        order: 15,
        open(post) {
          if (!post.isReply || post.isClone || !post.isHidden || !getHiddenData(post)) return false;
          return menuPost = post;
        }
      });
    }
  },

  hide: hidePost,
  show: showPost
};
export default PostHiding;
