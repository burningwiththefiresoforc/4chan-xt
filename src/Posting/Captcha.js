import $ from "../platform/$";
// import CaptchaReplace from "./Captcha.replace";
import CaptchaT from "./Captcha.t";
import meta from '../../package.json';
import Main from "../main/Main";
import Keybinds from "../Miscellaneous/Keybinds";
import $$ from "../platform/$$";
import QR from "./QR";
import { Conf, d, doc } from "../globals/globals";
import { MINUTE, SECOND } from "../platform/helpers";

const Captcha = {
  cache: {
    init() {
      // $.on(d, 'SaveCaptcha', e => {
      //   return this.saveAPI(e.detail);
      // });
      $.on(d, 'NoCaptcha', e => {
        return this.noCaptcha(e.detail);
      });
    },

    captchas: [],

    getCount() { return this.captchas.length; },

    neededRaw() {
      return !(this.haveCookie() || this.captchas.length || QR.req || this.submitCB) && ((QR.posts.length > 1) || Conf['Auto-load captcha'] || !QR.posts[0].isOnlyQuotes() || QR.posts[0].file);
    },

    needed() { return this.neededRaw() && $.event('LoadCaptcha'); },

    haveCookie: () => /\b_ct=/.test(d.cookie) && (QR.posts[0].thread !== 'new'),

    getOne() {
      delete this.prerequested;
      this.clear();
      let captcha = this.captchas.shift();
      if (captcha) {
        this.count();
        return captcha;
      } else {
        return null;
      }
    },

    request(isReply) {
      if (!this.submitCB && $.event('RequestCaptcha', {isReply})) return;
      return cb => {
        this.submitCB = cb;
        this.updateCount();
      };
    },

    abort() {
      if (this.submitCB) {
        delete this.submitCB;
        $.event('AbortCaptcha');
        this.updateCount();
      }
    },

    // saveAPI(captcha) {
    //   let cb = this.submitCB;
    //   if (cb) {
    //     delete this.submitCB;
    //     cb(captcha);
    //     this.updateCount();
    //   } else {
    //     this.save(captcha);
    //   }
    // },

    noCaptcha(detail) {
      let cb = this.submitCB;
      if (cb) {
        if (!this.haveCookie() || detail?.error) {
          QR.error(detail?.error || 'Failed to retrieve captcha.');
          QR.captcha.setup(d.activeElement === QR.nodes.status);
        }
        delete this.submitCB;
        cb();
        this.updateCount();
      }
    },

    // save(captcha) {
    //   let cb = this.submitCB;
    //   if (cb) {
    //     this.abort();
    //     cb(captcha);
    //     return;
    //   }
    //   this.captchas.push(captcha);
    //   this.captchas.sort((a, b) => a.timeout - b.timeout);
    //   this.count();
    // },

    clear() {
      if (this.captchas.length) {
        let i;
        const now = Date.now();
        for (i = 0; i < this.captchas.length; i++) {
          var captcha = this.captchas[i];
          if (captcha.timeout > now) break;
        }
        if (i) {
          this.captchas = this.captchas.slice(i);
          this.count();
        }
      }
    },

    count() {
      clearTimeout(this.timer);
      if (this.captchas.length) this.timer = setTimeout(this.clear.bind(this), this.captchas[0].timeout - Date.now());
      this.updateCount();
    },

    updateCount() { $.event('CaptchaCount', this.captchas.length); }
  },
  t: CaptchaT,
};
export default Captcha;
