import Toast from 'tdesign-miniprogram/toast/index'

type ReservationStatus = 'pending' | 'approved' | 'cancelled' | 'verified'

const statusMeta: Record<
  ReservationStatus,
  { text: string; theme: 'primary' | 'success' | 'default' | 'warning' }
> = {
  pending: { text: '待审核', theme: 'primary' },
  approved: { text: '已确认', theme: 'success' },
  cancelled: { text: '已取消', theme: 'default' },
  verified: { text: '已核销', theme: 'success' }
}

Page({
  data: {
    loading: false,
    filterPublisherId: '',
    filterTitle: '',
    displayList: [] as Array<{
      id: string
      publisherId: string
      title: string
      datetime: string
      location: string
      slot: string
      people: number
      code: string
      status: ReservationStatus
      cover: string
      statusText: string
      statusTheme: string
      type?: string
      name?: string
      phone?: string
      matter?: string
    }>
  },

  onLoad(options: Record<string, string | undefined>) {
    if (options?.publisherId) {
      this.setData({
        filterPublisherId: options.publisherId,
        filterTitle: options.title ? decodeURIComponent(options.title) : ''
      })
    }
  },

  onShow() {
    this.loadReservations()
  },

  onBack() {
    wx.navigateBack({ delta: 1 })
  },

  async loadReservations() {
    this.setData({ loading: true })
    try {
      const params: Record<string, any> = { action: 'list' }
      if (this.data.filterPublisherId) {
        params.publisherId = this.data.filterPublisherId
      }
      const res = await wx.cloud.callFunction({
        name: 'reservation',
        data: params
      })
      if (!res.result?.success) {
        throw new Error(res.result?.error || '获取预约列表失败')
      }
      const rawData = Array.isArray(res.result.data) ? res.result.data : []
      const filteredData = this.data.filterPublisherId
        ? rawData.filter((item) => item.publisherId === this.data.filterPublisherId)
        : rawData
      const records = filteredData.map((item: any) => {
        const statusInfo = statusMeta[item.status as ReservationStatus] || statusMeta.pending
        const isDaily = item.type === 'daily'
        const isEmergency = item.type === 'emergency'
        
        // 处理日期和时间
        const datePart = item.publisherDate || ''
        const start = item.publisherStartTime || ''
        const end = item.publisherEndTime || ''
        const timeRange = start && end ? `${start} - ${end}` : start || end
        const datetime = timeRange ? `${datePart} ${timeRange}`.trim() : datePart || item.slotLabel || ''
        
        // 处理标题：日常预约/紧急增项显示预约事项，专稿预约显示标题
        let title = item.publisherTitle || item.slotLabel || '未命名预约'
        if ((isDaily || isEmergency) && item.matter) {
          title = item.matter
        }
        
        // 处理地点：日常预约/紧急增项不显示地点或显示默认值
        let location = item.publisherLocation || '线上/线下待定'
        if (isDaily || isEmergency) {
          location = '待定'
        }
        
        return {
          id: item._id,
          publisherId: item.publisherId || '',
          title,
          datetime,
          location,
          slot: item.slotLabel || (isDaily && timeRange ? timeRange : ''),
          people: item.people || 1,
          code: item.code || '-',
          status: (item.status as ReservationStatus) || 'pending',
          cover: item.publisherCover || '',
          statusText: statusInfo.text,
          statusTheme: statusInfo.theme,
          type: item.type || 'normal',
          // 日常预约/紧急增项特有字段
          name: item.name || '',
          phone: item.phone || '',
          matter: item.matter || ''
        }
      })
      this.setData({ displayList: records, loading: false })
    } catch (error) {
      this.setData({ loading: false })
      Toast({
        context: this,
        selector: '#reservation-list-toast',
        icon: 'error',
        message: (error as Error).message || '获取预约列表失败'
      })
    }
  },

  onClearFilter() {
    if (!this.data.filterPublisherId) return
    this.setData({ filterPublisherId: '', filterTitle: '' }, () => {
      this.loadReservations()
    })
  },

  onCancelReservation(e: WechatMiniprogram.TouchEvent) {
    const { id } = e.currentTarget.dataset
    if (!id) return
    wx.showModal({
      title: '取消预约',
      content: '确定要取消并删除本条预约记录吗？',
      confirmText: '删除预约',
      confirmColor: '#165DFF',
      success: async (res) => {
        if (res.confirm) {
          try {
            const result = await wx.cloud.callFunction({
              name: 'reservation',
              data: {
                action: 'remove',
                reservationId: id
              }
            })
            if (!result.result?.success) {
              throw new Error(result.result?.error || '删除失败')
            }
            Toast({ context: this, selector: '#reservation-list-toast', message: '预约记录已删除' })
            this.loadReservations()
          } catch (error) {
            Toast({
              context: this,
              selector: '#reservation-list-toast',
              icon: 'error',
              message: (error as Error).message || '删除失败，请稍后重试'
            })
          }
        }
      }
    })
  },

  onViewTicket(e: WechatMiniprogram.TouchEvent) {
    const { id, title, datetime, code } = e.currentTarget.dataset || {}
    if (!id) {
      Toast({ context: this, selector: '#reservation-list-toast', icon: 'error', message: '缺少预约信息' })
      return
    }
    const query = [
      `id=${id}`,
      `title=${encodeURIComponent(title || '')}`,
      `datetime=${encodeURIComponent(datetime || '')}`,
      `code=${encodeURIComponent(code || '')}`
    ].join('&')
    wx.navigateTo({ url: `/pages/reservation/certificate/index?${query}` })
  },

  onRebook(e: WechatMiniprogram.TouchEvent) {
    wx.navigateTo({ url: '/pages/reservation/portal/index' })
  }
})

