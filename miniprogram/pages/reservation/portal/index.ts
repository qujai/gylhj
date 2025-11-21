Page({
  data: {
    portalItems: [
      {
        text: '常规预约',
        icon: 'calendar',
        desc: '适用于日常预约流程',
        url: '/pages/reservation/daily/index'
      },
      {
        text: '紧急增项',
        icon: 'flash',
        desc: '快速处理临时新增需求',
        url: '/pages/reservation/emergency/index',
        tag: '加急',
        tagIcon: 'warning'
      }
    ],
    recordAction: {
      text: '预约记录',
      icon: 'view-list',
      desc: '查看历史预约与处理进度'
    }
  },

  onItemTap(e: WechatMiniprogram.TouchEvent) {
    const index = e.currentTarget.dataset.index
    const item = this.data.portalItems[index]
    if (item.url) {
      wx.navigateTo({ url: item.url })
    }
  },

  onRecordTap() {
    wx.navigateTo({ url: '/pages/reservation/list/index' })
  }
})

