import Callbacks from "../classes/Callbacks";
import Config from "../config/Config";
import Get from "../General/Get";
import Header from "../General/Header";
import UI from "../General/UI";
import { Conf, d, doc, g } from "../globals/globals";
import Nav from "../Miscellaneous/Nav";
import $ from "../platform/$";
import { SECOND } from "../platform/helpers";
import ImageCommon from "./ImageCommon";
import MediaControls from "./ImageMediaControls/MediaControls"
import Volume from "./Volume";
import Sound from "./Sound";
import type { default as Post, PostClone } from "../classes/Post";
import Icon from "../Icons/icon";

/*
 * decaffeinate suggestions:
 * DS102: Remove unnecessary code created because of implicit returns
 * Full docs: https://github.com/decaffeinate/decaffeinate/blob/main/docs/suggestions.md
 */
let expandAllOn, expandAllEl, contractLinkEl;

const forPostsAndClones = fn => g.posts.forEach(post => [post, ...post.clones].forEach(fn));

function onThumbClick(e) {
  if ($.modifiedClick(e)) return;
  const post = Get.postFromNode(this);
  const {file} = post;
  if (file.isExpanded && ImageCommon.onControls(e)) return;
  e.preventDefault();
  !Conf.Autoplay && file.fullImage?.paused
    ? file.fullImage.play() : toggleImage(post);
}

function toggleAllImages() {
  $.event('CloseMenu');
  const threadRoot = Nav.getThread();
  const expanding = expandAllOn = $.hasClass(expandAllEl, 'expand-all-shortcut');
  const title = `${expanding ? 'Contract' : 'Expand'} All Images`;
  expandAllEl.className = `${expanding ? 'contract' : 'expand'}-all-shortcut`;
  expandAllEl.title = title;
  Icon.set(expandAllEl, expanding ? 'shrink' : 'expand', title);
  const func = expanding ? expandImage : contractImage;

  forPostsAndClones(post => {
    const {file} = post;
    if (!file || (!file.isImage && !file.isVideo) || !doc.contains(post.nodes.root)) return;

    if (expanding &&
      ((!Conf['Expand spoilers']   && file.isSpoiler) ||
       (!Conf['Expand videos']     && file.isVideo) ||
       (Conf['Expand from here']   && (Header.getTopOf(file.thumb) < 0)) ||
       (Conf['Expand thread only'] && (g.VIEW === 'index') && !threadRoot?.contains(file.thumb))))
        return;

    $.queueTask(func, post);
  });
}

function playVisibleVideos() {
  forPostsAndClones(({file}) => {
    if (!file || !file.isVideo || !file.isExpanded) return;

    const video = file.fullImage;
    const visible = ($.hasAudio(video) && !video.muted) || Header.isNodeVisible(video);
    if (visible && file.wasPlaying) {
      delete file.wasPlaying;
      video.play();
    } else if (!visible && !video.paused) {
      file.wasPlaying = true;
      video.pause();
    }
  });
}

function setImageFitness() {
  return $[this.checked ? 'addClass' : 'rmClass'](doc, this.name.toLowerCase().replace(/\s+/g, '-'));
}

function toggleImage(post) {
  if (!post.file.isExpanding && !post.file.isExpanded) {
    post.file.scrollIntoView = Conf['Scroll into view'];
    expandImage(post);
    return;
  }

  contractImage(post);

  if (Conf['Advance on contract']) {
    let next = post.nodes.root;
    while ((next = $.x("following::div[contains(@class,'postContainer')][1]", next))) {
      if (!$('.stub', next) && (next.offsetHeight !== 0)) break;
    }
    if (next) Header.scrollTo(next);
  }
}

function contractImage(post) {
  let bottom, el, oldHeight, scrollY;
  const {file} = post;

  if (el = file.fullImage) {
    const top = Header.getTopOf(el);
    bottom = top + el.getBoundingClientRect().height;
    oldHeight = d.body.clientHeight;
    ({scrollY} = window);
  }

  $.rmClass(post.nodes.root, 'expanded-image');
  $.rmClass(file.thumb,      'expanding');
  $.rm(file.videoControls);
  file.thumbLink.href   = file.url;
  file.thumbLink.target = '_blank';

  for (const x of ['isExpanding', 'isExpanded', 'videoControls', 'wasPlaying', 'scrollIntoView'])
    delete file[x];

  if (!el) return;

  if (doc.contains(el)) {
    bottom <= 0
      // For images entirely above us, scroll to remain in place.
      ? window.scrollBy(0, ((scrollY - window.scrollY) + d.body.clientHeight) - oldHeight)
      // For images not above us that would be moved above us, scroll to the thumbnail.
      : Header.scrollToIfNeeded(post.nodes.root);
    // If we have scrolled right viewing an expanded image, return to the left.
    if (window.scrollX > 0) window.scrollBy(-window.scrollX, 0);
  }

  $.off(el, 'error', onImageError);
  ImageCommon.pushCache(el);
  if (file.isVideo) {
    ImageCommon.pause(el);
    $.off(el, 'mouseout', onVideoDrag);
  }
  if (Conf['Restart when Opened']) ImageCommon.rewind(file.thumb);
  delete file.fullImage;
  $.queueTask(() => {
    // XXX Work around Chrome/Chromium not firing mouseover on the thumbnail.
    if (file.isExpanding || file.isExpanded) return;
    $.rmClass(el, 'full-image');
    if (el.id) return;
    $.rm(el);
  });

  if (file.audio) {
    file.audio.remove();
    delete file.audio;
    if (file.audioSlider) {
      file.audioSlider.remove();
      delete file.audioSlider;
    }
  }

  if (file.imageMediaControls) {
    $.rm(file.imageMediaControls);
    delete file.imageMediaControls;
  }
}

function expandImage(post: Post, src?: string) {
  const {file} = post;
  const {thumb, thumbLink, isVideo } = file;
  // Do not expand images of hidden/filtered replies, or already expanded pictures.
  if (post.isHidden || file.isExpanding || file.isExpanded) return;

  $.addClass(thumb, 'expanding');
  file.isExpanding = true;

  let el = file.fullImage;
  if (!el) {
    if (ImageCommon.cache?.dataset.fileID === `${post.fullID}.${file.index}`) {
      el = ImageCommon.popCache();
      if (Conf['Restart when Opened'] && el.id !== 'ihover') ImageCommon.rewind(el);
      el.removeAttribute('id');
    } else {
      el = $.el(isVideo ? 'video' : 'img');
      el.dataset.fileID = `${post.fullID}.${file.index}`;
      el.src = src || file.url;
    }
    $.on(el, 'error', onImageError);
    file.fullImage = el;
  }

  el.className = 'full-image';
  $.after(thumb, el);

  if (isVideo) {
    // add contract link to file info
    if (!file.videoControls) {
      file.videoControls = contractLinkEl.cloneNode(true);
      $.add(file.text, file.videoControls);
    }

    // disable link to file so native controls can work
    thumbLink.removeAttribute('href');
    thumbLink.removeAttribute('target');

    el.loop = true;
    Volume.setup(el);
    setupExpandedVideo(post);
  }

  if (!isVideo)
    $.asap((() => el.naturalHeight), () => completeExpand(post));
  else if (el.readyState >= el.HAVE_METADATA)
    completeExpand(post);
  else
    $.on(el, 'loadedmetadata', () => completeExpand(post));

  if (Conf['Enable sound posts'] && Conf['Allow Sound']) Sound.setupSoundpost(el, file);

  if (Conf['Image Media Controls']) addMediaControls(file, el, thumbLink);
}

function addMediaControls(file, el, thumbLink) {
  const controls = $.el('div', MediaControls());
  const [y, x] = Conf.imageMediaControlsPosition.split('-');
  [...controls.childNodes][0].classList.add(`media-controls-${x}`, `media-controls-${y}`);
  const container = $.el('div', {className: 'media-controls-container'});
  const wrapper = $.el('div', {className: 'media-controls-wrapper'});
  file.imageMediaControls = container;
  $.add(container, [...controls.childNodes]);
  $.add(wrapper, el);
  $.add(container, wrapper);
  $.prepend(thumbLink, container);

  let rotation = 0;
  let initialImageContentWidth = 0;

  // 0 to 3 quarter turns
  const rotationState = () => ((rotation % 4) + 4) % 4;

  const compensateTransformedSize = () => {
    const { width, height } = wrapper.getBoundingClientRect();
    el.style.maxHeight = rotationState() % 2 ? `${initialImageContentWidth}px` : '';
    Object.assign(container.style, { width: `${width}px`, height: `${height}px` });
  };

  const sizeObserver = new ResizeObserver(compensateTransformedSize);

  // Capture width once the element is actually laid out, regardless of
  // whether expansion was triggered by click or keybinding.
  new ResizeObserver((entries, obs) => {
    const w = entries[0]?.contentRect.width ?? 0;
    if (w > 0) {
      initialImageContentWidth = w;
      el.style.maxWidth = `${w}px`;
      el.style.maxHeight = '';
      obs.disconnect();
    }
  }).observe(el);

  const rotateOnClick = (action: string, step: number) => {
    $.on(thumbLink.querySelector(`[data-action="${action}"]`), 'click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      rotation += step;
      sizeObserver.observe(wrapper);
      wrapper.setAttribute('rotation', String(rotationState()));
      compensateTransformedSize();
    });
  };
  rotateOnClick('rotateLeft', -1);
  rotateOnClick('rotateRight', 1);
}

function completeExpand(post) {
  const {file} = post;
  if (!file.isExpanding) return; // contracted before the image loaded

  const bottom = Header.getTopOf(file.thumb) + file.thumb.getBoundingClientRect().height;
  const oldHeight = d.body.clientHeight;
  const {scrollY} = window;

  $.addClass(post.nodes.root, 'expanded-image');
  $.rmClass(file.thumb,      'expanding');
  file.isExpanded = true;
  delete file.isExpanding;

  // Scroll to keep our place in the thread when images are expanded above us.
  if (doc.contains(post.nodes.root) && (bottom <= 0))
    window.scrollBy(0, ((scrollY - window.scrollY) + d.body.clientHeight) - oldHeight);

  // Scroll to display full image.
  if (file.scrollIntoView) {
    delete file.scrollIntoView;
    const imageBottom = Math.min(doc.clientHeight - file.fullImage.getBoundingClientRect().bottom - 25, Header.getBottomOf(file.fullImage));
    if (imageBottom < 0) window.scrollBy(0, Math.min(-imageBottom, Header.getTopOf(file.fullImage)));
  }

  if (file.isVideo) playExpandedVideo(post, Conf.Autoplay, Conf['Show Controls']);
}

function playExpandedVideo(post: Post, playing: boolean, controls: boolean) {
  const {audio} = post.file;
  const fullImage = post.file.fullImage as HTMLVideoElement
  if (!playing && !audio) {
    fullImage.controls = controls;
    return;
  }
  fullImage.controls = false;
  $.asap(() => doc.contains(fullImage), () => {
    !d.hidden && Header.isNodeVisible(fullImage)
      ? fullImage.play() : (post.file.wasPlaying = true);
  });
  fullImage.controls = controls && !audio;
}

function onVideoDrag(this: HTMLElement, e: Event) {
  // dragging to the left contracts the video
  if (((e as MouseEvent).buttons & 1) && (e as MouseEvent).clientX <= this.getBoundingClientRect().left)
    toggleImage(Get.postFromNode(this));
}

function setupExpandedVideo(post) {
  $.on(post.file.fullImage, 'mouseout', onVideoDrag);
  if (post.file.videoControls)
    $.on(post.file.videoControls.firstElementChild, 'click', () => toggleImage(post));
}

function onImageError() {
  const post = Get.postFromNode(this);
  $.rm(this);
  delete post.file.fullImage;
  // Images can error:
  //  - before the image started loading.
  //  - after the image started loading.
  // Don't try to re-expand if it was already contracted.
  if (!post.file.isExpanding && !post.file.isExpanded) return;
  if (ImageCommon.decodeError(this, post.file)) return contractImage(post);
  // Don't autoretry images from the archive.
  if (ImageCommon.isFromArchive(this)) return contractImage(post);
  ImageCommon.error(this, post, post.file, 10 * SECOND, function(URL) {
    if (post.file.isExpanding || post.file.isExpanded) {
      contractImage(post);
      if (URL) return expandImage(post, URL);
    }
  });
}

function makeImageSubEntry(name, desc) {
  const label = UI.checkbox(name, name);
  label.title = desc;
  const input = label.firstElementChild;
  if (['Fit width', 'Fit height'].includes(name)) $.on(input, 'change', setImageFitness);
  $.event('change', null, input);
  $.on(input, 'change', $.cb.checked);
  return {el: label};
}

const ImageExpand = {
  init() {
    if (!(this.enabled = Conf['Image Expansion'] && ['index', 'thread'].includes(g.VIEW))) return;

    expandAllEl = $.el('a', {
      className: 'expand-all-shortcut',
      title: 'Expand All Images',
      href: 'javascript:;'
    });
    Icon.set(expandAllEl, 'expand', 'Expand All Images');

    $.on(expandAllEl, 'click', toggleAllImages);
    Header.addShortcut('expand-all', expandAllEl, 520);
    $.on(d, 'scroll visibilitychange', playVisibleVideos);
    contractLinkEl = $.el('span', {className: 'video-controls'});
    $.extend(contractLinkEl, {innerHTML: " <a href=\"javascript:;\" title=\"You can also contract the video by dragging it to the left.\">contract</a>"});

    Callbacks.Post.push({ name: 'Image Expansion', cb: this.node });
  },

  node(this: Post | PostClone) {
    if (!this.file || (!this.file.isImage && !this.file.isVideo)) return;
    $.on(this.file.thumbLink, 'click', onThumbClick);

    if (this.isClone) {
      if (this.file.isExpanding) {
        // If we clone a post where the image is still loading,
        // make it loading in the clone too.
        contractImage(this);
        expandImage(this);

      } else if (this.file.isExpanded && this.file.isVideo) {
        Volume.setup(this.file.fullImage);
        setupExpandedVideo(this);
        playExpandedVideo(this, !this.origin.file.fullImage?.paused || this.origin.file.wasPlaying, this.file.fullImage.controls);
      }

    } else if (expandAllOn && !this.isHidden && !this.isFetchedQuote &&
      (Conf['Expand spoilers'] || !this.file.isSpoiler) &&
      (Conf['Expand videos'] || !this.file.isVideo)) {
        expandImage(this);
      }
  },

  toggle: toggleImage,
  contract: contractImage,
  cb: { toggleAll: toggleAllImages },

  menu: {
    init() {
      if (!ImageExpand.enabled) return;

      const el = $.el('span', {
        textContent: 'Image Expansion',
        className:   'image-expansion-link'
      });

      const subEntries = [];
      for (const name in Config.imageExpansion) {
        subEntries.push(makeImageSubEntry(name, Config.imageExpansion[name][1]));
      }

      Header.menu.addEntry({ el, order: 105, subEntries });
    }
  }
};
export default ImageExpand;
