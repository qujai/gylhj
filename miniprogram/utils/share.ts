const defaultShareAppMessage: WechatMiniprogram.Page.ShareAppMessageReturn = {
  title: '云投稿 · 云预约',
  path: '/pages/index/index'
}

const defaultShareTimeline: WechatMiniprogram.Page.ShareTimelineReturn = {
  title: '云投稿 · 云预约',
  query: ''
}

function resolveShareContent<T extends Record<string, any>>(
  custom: T | void,
  pageData: T | void,
  fallback: T
): T {
  if (custom && typeof custom === 'object') {
    return { ...fallback, ...custom }
  }
  if (pageData && typeof pageData === 'object') {
    return { ...fallback, ...pageData }
  }
  return { ...fallback }
}

const originalPage = Page

;(Page as any) = function overridePage(options: WechatMiniprogram.Page.Options<any, any>) {
  const enhancedOptions = { ...options }

  function enableShareMenu(this: any) {
    if (this?.__shareMenuInited) return
    if (typeof wx?.showShareMenu === 'function') {
      wx.showShareMenu({
        withShareTicket: true,
        menus: ['shareAppMessage', 'shareTimeline']
      })
      this.__shareMenuInited = true
    }
  }

  const userShareAppMessage = enhancedOptions.onShareAppMessage
  enhancedOptions.onShareAppMessage = function (...args: any[]) {
    const custom = typeof userShareAppMessage === 'function' ? userShareAppMessage.apply(this, args) : undefined
    const pageShare = (this as any)?.data?.shareConfig?.appMessage
    return resolveShareContent(custom, pageShare, defaultShareAppMessage)
  }

  const userShareTimeline = enhancedOptions.onShareTimeline
  enhancedOptions.onShareTimeline = function (...args: any[]) {
    const custom = typeof userShareTimeline === 'function' ? userShareTimeline.apply(this, args) : undefined
    const pageShare = (this as any)?.data?.shareConfig?.timeline
    return resolveShareContent(custom, pageShare, defaultShareTimeline)
  }

  const userOnLoad = enhancedOptions.onLoad
  enhancedOptions.onLoad = function (...args: any[]) {
    enableShareMenu.call(this)
    if (typeof userOnLoad === 'function') {
      userOnLoad.apply(this, args)
    }
  }

  const userOnShow = enhancedOptions.onShow
  enhancedOptions.onShow = function (...args: any[]) {
    enableShareMenu.call(this)
    if (typeof userOnShow === 'function') {
      userOnShow.apply(this, args)
    }
  }

  return originalPage(enhancedOptions)
}

export {}

