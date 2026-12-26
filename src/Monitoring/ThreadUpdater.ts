import $ from "../platform/$";
import Callbacks from '../classes/Callbacks';
import Notice from '../classes/Notice';
import Post from '../classes/Post';
import Main from '../main/Main';
import PageReady from '../main/PageReady';
import Config from '../config/Config';
import Settings from '../General/Settings';
import QuoteThreading from '../Quotelinks/QuoteThreading';
import Unread from './Unread';
import Header from '../General/Header';
import { g, Conf, d, doc } from '../globals/globals';
import UI from '../General/UI';
import { MINUTE, SECOND } from '../platform/helpers';
import type Thread from '../classes/Thread';

/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * DS201: Simplify complex destructure assignments
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */

const BEEP = `https://s.4cdn.org/media/beep.ogg`;

let updaterAudio: HTMLAudioElement;
let timerEl, statusEl;
let currentThread, threadRoot, livePostIDs, liveFileIDs;
let ownPostID, checkPostCount = 0, outdateCount;
let updateDelay, secondsLeft, timeoutID;
let updateReq: XMLHttpRequest;

const canScroll = () => Conf['Scroll BG'] || !d.hidden;

function playBeep(repeatIfPlaying = true) {
  const source = Conf.beepSource || BEEP;
  if (updaterAudio.src !== source) updaterAudio.src = source;
  updaterAudio.volume = Math.max(.01, Math.min(+Conf.beepVolume, 1));
  if (updaterAudio.paused) updaterAudio.play();
  else if (repeatIfPlaying) $.one(updaterAudio, 'ended', playBeep);
}

function onOwnPost(e) {
  if (e.detail.threadID !== currentThread.ID) return;
  ownPostID = e.detail.postID;
  checkPostCount = 0;
  outdateCount = 0;
  scheduleUpdate();
}

function onUpdaterVisibility() {
  if (d.hidden) return;
  // Reset the counter when we focus this tab.
  outdateCount = 0;
  if (secondsLeft > updateDelay) scheduleUpdate();
}

function onIntervalChange(e) {
  let val = parseInt(this.value, 10);
  if (!(val >= 1)) val = 1;
  updateDelay = (this.value = val);
  if (e) $.cb.value.call(this);
}

function onUpdaterLoad(this: XMLHttpRequest) {
  if (this !== updateReq) return; // aborted
  switch (this.status) {
    case 200:
      parseThreadUpdate(this);
      return currentThread.isArchived ? killUpdaterThread() : scheduleUpdate();
    case 404:
      // XXX workaround for 4chan sending false 404s
      return $.ajax(g.SITE.urls.catalogJSON({boardID: currentThread.board.ID}), { onloadend() {
        let confirmed = false;
        if (this.status === 200) {
          confirmed = true;
          for (var page of this.response) {
            for (var thread of page.threads) {
              if (thread.no === currentThread.ID) {
                confirmed = false;
                break;
              }
            }
          }
        }
        confirmed ? killUpdaterThread() : showUpdateError(this);
      }});
    default: showUpdateError(this);
  }
}

function killUpdaterThread() {
  currentThread.kill();
  scheduleUpdate();
  $.event('ThreadUpdate', {
    404: true,
    threadID: currentThread.fullID
  });
}

function showUpdateError(req) {
  if (req.status === 304) setUpdaterText(statusEl, '');
  scheduleUpdate();

  if (!req.status)
    setUpdaterText(statusEl, 'Connection Error', 'warning');
  else if (req.status !== 304)
    setUpdaterText(statusEl, `${req.statusText} (${req.status})`, 'warning');
}

function scheduleUpdate() {
  clearTimeout(timeoutID);

  if (currentThread.isDead) {
    setUpdaterText(statusEl, (currentThread.isArchived ? 'Archived' : '404'), 'warning');
    setUpdaterText(timerEl, '');
    return;
  }

  // Fetching your own posts after posting
  if (ownPostID && (checkPostCount < 5)) {
    setUpdaterText(timerEl, '...', 'loading');
    timeoutID = setTimeout(updateThread, ++checkPostCount * SECOND);
    return;
  }

  if (!Conf['Auto Update']) {
    setUpdaterText(timerEl, 'Update');
    return;
  }

  if (Conf['Optional Increase']) {
    // Lower the max refresh rate limit on visible tabs.
    const limit = d.hidden ? 10 : 5;
    const j = Math.min(outdateCount, limit);

    // 1 second to 100, 30 to 300.
    const cur = (Math.floor(updateDelay * 0.1) || 1) * j * j;
    secondsLeft = $.minmax(cur, updateDelay, 300);
  } else {
    secondsLeft = updateDelay;
  }

  tickUpdateTimer();
}

function openIntervalSetting() {
  Settings.open('Advanced');
  const settings = $.id('fourchanx-settings');
  $('input[name=Interval]', settings).focus();
}

function setUpdaterText(el, text, klass?) {
  // Prevent the creation of a new DOM Node by setting the text node's data.
  let node = el.firstChild;
  node ? (node.data = text) : (el.textContent = text);
  el.className = klass ?? (text === '' ? 'empty' : '');
}

function tickUpdateTimer() {
  if (secondsLeft) {
    setUpdaterText(timerEl, secondsLeft);
    timeoutID = setTimeout(tickUpdateTimer, 1000);
  } else {
    outdateCount++;
    updateThread();
  }
  secondsLeft--;
}

function updateThread() {
  clearTimeout(timeoutID);
  setUpdaterText(timerEl, '...', 'loading');
  const oldReq = updateReq;
  if (oldReq) {
    updateReq = undefined;
    oldReq.abort();
  }
  updateReq = $.whenModified(
    g.SITE.urls.threadJSON({boardID: currentThread.board.ID, threadID: currentThread.ID}),
    'ThreadUpdater',
    onUpdaterLoad,
    { timeout: MINUTE }
  );
}

function updateThreadFlag(type, status) {
  if (currentThread[`is${type}`] === status) return;
  currentThread.setStatus(type, status);
  if ((type === 'Closed') && currentThread.isArchived) return;
  const change = type === 'Sticky' ? status ? 'now a sticky'
    : 'not a sticky anymore' : status ? 'now closed' : 'not closed anymore';
  new Notice('info', `The thread is ${change}.`, 30);
}

function parseThreadUpdate(req: XMLHttpRequest) {
  let ipCountEl, post, ID;
  const postObjects = req.response.posts;
  const OP = postObjects[0];
  const thread: Thread = currentThread;
  const {board} = thread;
  const lastPost = livePostIDs[livePostIDs.length - 1];

  // XXX Reject updates that falsely delete the last post.
  if ((postObjects[postObjects.length-1].no < lastPost) &&
    ((new Date(req.getResponseHeader('Last-Modified')) - thread.posts.get(lastPost).info.date) < (30 * SECOND))) return;

  g.SITE.Build.spoilerRange[board] = OP.custom_spoiler;
  thread.setStatus('Archived', !!OP.archived);
  updateThreadFlag('Sticky', !!OP.sticky);
  updateThreadFlag('Closed', !!OP.closed);
  thread.postLimit = !!OP.bumplimit;
  thread.fileLimit = !!OP.imagelimit;
  if (OP.unique_ips) thread.ipCount = OP.unique_ips;

  const posts    = []; // new post objects
  const index    = []; // existing posts
  const files    = []; // existing files
  const newPosts = []; // new post fullID list for API

  // Build the index, create posts.
  for (var postObject of postObjects) {
    ID = postObject.no;
    index.push(ID);
    if (postObject.fsize) files.push(ID);

    // Insert new posts, not older ones.
    if (ID <= lastPost) continue;

    // XXX Resurrect wrongly deleted posts.
    if ((post = thread.posts.get(ID)) && !post.isFetchedQuote) {
      post.resurrect();
      continue;
    }

    newPosts.push(`${board}.${ID}`);
    var node = g.SITE.Build.postFromObject(postObject, board.ID);
    posts.push(new Post(node, thread, board));
    // Fetching your own posts after posting
    if (ownPostID === ID) ownPostID = undefined;
  }

  // Check for deleted posts.
  const deletedPosts = [];
  for (ID of livePostIDs) {
    if (!index.includes(ID)) {
      thread.posts.get(ID).kill();
      deletedPosts.push(`${board}.${ID}`);
    }
  }
  livePostIDs = index;

  // Check for deleted files.
  const deletedFiles = [];
  for (ID of liveFileIDs) {
    if (!(files.includes(ID) || deletedPosts.includes(`${board}.${ID}`))) {
      thread.posts.get(ID).kill(true);
      deletedFiles.push(`${board}.${ID}`);
    }
  }
  liveFileIDs = files;

  if (!posts.length) {
    setUpdaterText(statusEl, '');
  } else {
    setUpdaterText(statusEl, `+${posts.length}`, 'new');
    outdateCount = 0;

    const unreadCount   = Unread.posts?.size;
    const unreadQYCount = Unread.postsQuotingYou?.size;

    Main.callbackNodes('Post', posts);

    if (d.hidden || !d.hasFocus()) {
      if (Conf['Beep Quoting You'] && (Unread.postsQuotingYou?.size > unreadQYCount)) {
        playBeep();
        if (Conf.Beep) playBeep();
      } else if (Conf.Beep && (Unread.posts?.size > 0) && (unreadCount === 0)) {
        playBeep();
      }
    }

    const scroll = Conf['Auto Scroll'] && canScroll() &&
      ((threadRoot.getBoundingClientRect().bottom - doc.clientHeight) < 25);

    let firstPost = null;
    for (post of posts) {
      if (!QuoteThreading.insert(post)) {
        firstPost ??= post.nodes.root;
        $.add(threadRoot, post.nodes.root);
      }
    }
    $.event('PostsInserted', null, threadRoot);

    if (scroll) {
      if (Conf['Bottom Scroll']) window.scrollTo(0, d.body.clientHeight);
      else if (firstPost) Header.scrollTo(firstPost);
    }
  }

  // Update IP count in original post form.
  if (OP.unique_ips && (ipCountEl = $.id('unique-ips'))) {
    ipCountEl.textContent = OP.unique_ips;
    ipCountEl.previousSibling.textContent = ipCountEl.previousSibling.textContent.replace(/\b(?:is|are)\b/, OP.unique_ips === 1 ? 'is' : 'are');
    ipCountEl.nextSibling.textContent = ipCountEl.nextSibling.textContent.replace(/\bposters?\b/, OP.unique_ips === 1 ? 'poster' : 'posters');
  }

  $.event('ThreadUpdate', {
    404: false,
    threadID: thread.fullID,
    newPosts,
    deletedPosts,
    deletedFiles,
    postCount: OP.replies + 1,
    fileCount: OP.images + !!OP.fsize,
    ipCount: OP.unique_ips
  });
}

const ThreadUpdater = {
  init(this: typeof ThreadUpdater) {

    // Chromium won't play audio created in an inactive tab until the tab has been focused, so set it up now.
    // XXX Sometimes the loading stalls in Firefox, esp. when opening in private browsing window followed by normal window.
    // Don't let it keep the loading icon on indefinitely.
    updaterAudio = $.el('audio');
    if ($.engine !== 'gecko') updaterAudio.src = BEEP;
    $.on(updaterAudio, 'error', () => {
      new Notice('error', updaterAudio.error.message || 'Error when trying to play thread updater beep.', 15);
    });

    // Return after the audio player is initiated, so it works in the settings preview.
    if ((g.VIEW !== 'thread') || !Conf['Thread Updater']) return;
    this.enabled = true;

    const html = '<span id="update-status" class="empty"></span><span id="update-timer" class="empty" title="Update now"></span>';
    let sc;
    if (Conf['Updater and Stats in Header']) {
      sc = $.el('span', {id: 'updater'});
      $.extend(sc, {innerHTML: html});
      Header.addShortcut('updater', sc, 100);
    } else {
      sc = UI.dialog('updater', {innerHTML: '<div class="move"></div>' + html});
      $.addClass(doc, 'float');
      $.ready(() => $.add(d.body, sc));
    }

    timerEl  = $('#update-timer', sc);
    statusEl = $('#update-status', sc);

    $.on(timerEl,  'click', updateThread);
    $.on(statusEl, 'click', updateThread);

    const updateLink = $.el('span', {className: 'brackets-wrap updatelink'});
    $.extend(updateLink, {innerHTML: '<a href="javascript:;">Update</a>'});
    PageReady.ready(() => {
      let navLinksBot = $('.navLinksBot');
      if (navLinksBot) $.add(navLinksBot, [$.tn(' '), updateLink]);
    });
    $.on(updateLink.firstElementChild, 'click', updateThread);

    const subEntries = [];
    for (const name in Config.updater.checkbox) {
      const el = UI.checkbox(name, name);
      el.title = Config.updater.checkbox[name][1];
      const input = el.firstElementChild;
      $.on(input, 'change', $.cb.checked);
      if (input.name === 'Auto Update') $.on(input, 'change', scheduleUpdate);
      subEntries.push({el});
    }

    const intervalEl = $.el('span', {innerHTML: '<a href="javascript:;">Interval</a>'});
    $.on(intervalEl, 'click', openIntervalSetting);
    subEntries.push({el: intervalEl});

    Header.menu.addEntry({
      el: $.el('span', {textContent: 'Updater'}),
      order: 110,
      subEntries
    });

    Callbacks.Thread.push({
      name: 'Thread Updater',
      cb:   this.node
    });
  },

  node() {
    currentThread = this;
    threadRoot    = this.nodes.root;
    outdateCount  = 0;

    // We must keep track of our own list of live posts/files
    // to provide an accurate deletedPosts/deletedFiles on update
    // as posts may be `kill`ed elsewhere.
    livePostIDs = [];
    liveFileIDs = [];
    this.posts.forEach((post) => {
      livePostIDs.push(post.ID);
      if (post.file) liveFileIDs.push(post.ID);
    });

    onIntervalChange.call($.el('input', {value: Conf.Interval}));

    $.on(d, 'QRPostSuccessful', onOwnPost);
    $.on(d, 'visibilitychange', onUpdaterVisibility);

    scheduleUpdate();
  },

  update: updateThread,
  playBeep,
  cb: { interval: onIntervalChange }
};
export default ThreadUpdater;
