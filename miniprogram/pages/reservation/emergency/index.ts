import Toast from 'tdesign-miniprogram/toast/index'
import { getCachedProfile } from '../../../utils/auth'

function pad(n: number) {
  return n < 10 ? `0${n}` : `${n}`
}

Page({
  data: {
    form: {
      name: '',
      phone: '',
      matter: '', // 预约事项
      selectedDate: '', // 选中的日期 YYYY-MM-DD
      selectedStartTime: '', // 选中的开始时间 HH:mm
      selectedEndTime: '' // 选中的结束时间 HH:mm
    },
    // 日期选择器
    datePickerVisible: false,
    datePickerValue: null as string | null,
    // 时间滚轮选择器
    startPickerVisible: false,
    endPickerVisible: false,
    startPickerValue: ['09', '00'] as [string, string],
    endPickerValue: ['18', '00'] as [string, string],
    hourOptions: Array.from({ length: 24 }).map((_, i) => ({ label: `${pad(i)} 时`, value: pad(i) })),
    minuteOptions: Array.from({ length: 60 }).map((_, i) => ({ label: `${pad(i)} 分`, value: pad(i) })),
    // 最小日期（今天）
    minDate: '',
    submitting: false,
    userProfile: null as Record<string, any> | null
  },

  onLoad() {
    try {
      // 设置最小日期为今天
      const today = new Date()
      const dateStr = this.formatDate(today)
      this.setData({ 
        minDate: dateStr,
        datePickerValue: dateStr
      })
      
      const cached = getCachedProfile()
      if (cached?.profile) {
        this.setData({ userProfile: cached.profile })
        this.prefillForm(cached.profile)
      }
    } catch (error) {
      console.error('页面加载错误:', error)
    }
  },

  // 格式化日期为 YYYY-MM-DD
  formatDate(date: Date): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  },

  onBack() {
    wx.navigateBack({ delta: 1 })
  },

  // 表单字段变更
  onFieldChange(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const field = e.currentTarget.dataset.field as keyof typeof this.data.form
    if (!field) return
    const value = e.detail.value
    const key = `form.${field}`
    this.setData({ [key]: value })
  },

  // 日期选择器相关
  onDatePickerTap() {
    this.setData({ datePickerVisible: true })
  },

  onDateConfirm(e: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const value = e.detail.value
    // 转换格式为 YYYY-MM-DD
    const date = new Date(value)
    const dateStr = this.formatDate(date)
    this.setData({
      'form.selectedDate': dateStr,
      datePickerVisible: false,
      datePickerValue: dateStr
    })
  },

  onDatePickerCancel() {
    this.setData({ datePickerVisible: false })
  },

  // 开始时间选择器相关
  onStartPickerTap() {
    if (!this.data.form.selectedDate) {
      Toast({ context: this, selector: '#emergency-toast', message: '请先选择日期' })
      return
    }
    const value = this.data.form.selectedStartTime ? this.data.form.selectedStartTime.split(':') : this.data.startPickerValue
    this.setData({ startPickerVisible: true, startPickerValue: value as [string, string] })
  },

  hideStartPicker() {
    this.setData({ startPickerVisible: false })
  },

  onStartPickerChange(e: WechatMiniprogram.CustomEvent<{ value: string[] }>) {
    const [hour, minute] = e.detail.value
    const timeStr = `${hour}:${minute}`
    this.setData({
      startPickerVisible: false,
      startPickerValue: e.detail.value as [string, string],
      'form.selectedStartTime': timeStr
    })

    // 如果结束时间早于或等于开始时间，清空结束时间
    if (this.data.form.selectedEndTime && this.compareTime(timeStr, this.data.form.selectedEndTime) >= 0) {
      this.setData({
        'form.selectedEndTime': '',
        endPickerValue: ['18', '00'] as [string, string]
      })
    }
  },

  // 结束时间选择器相关
  onEndPickerTap() {
    if (!this.data.form.selectedDate) {
      Toast({ context: this, selector: '#emergency-toast', message: '请先选择日期' })
      return
    }
    if (!this.data.form.selectedStartTime) {
      Toast({ context: this, selector: '#emergency-toast', message: '请先选择开始时间' })
      return
    }
    const value = this.data.form.selectedEndTime ? this.data.form.selectedEndTime.split(':') : this.data.endPickerValue
    this.setData({ endPickerVisible: true, endPickerValue: value as [string, string] })
  },

  hideEndPicker() {
    this.setData({ endPickerVisible: false })
  },

  onEndPickerChange(e: WechatMiniprogram.CustomEvent<{ value: string[] }>) {
    const [hour, minute] = e.detail.value
    const timeStr = `${hour}:${minute}`

    if (this.data.form.selectedStartTime && this.compareTime(this.data.form.selectedStartTime, timeStr) >= 0) {
      Toast({ context: this, selector: '#emergency-toast', message: '结束时间必须晚于开始时间' })
      return
    }

    this.setData({
      endPickerVisible: false,
      endPickerValue: e.detail.value as [string, string],
      'form.selectedEndTime': timeStr
    })
  },

  // 比较两个时间字符串 HH:mm
  compareTime(time1: string, time2: string): number {
    const [h1, m1] = time1.split(':').map(Number)
    const [h2, m2] = time2.split(':').map(Number)
    const total1 = h1 * 60 + m1
    const total2 = h2 * 60 + m2
    return total1 - total2
  },

  // 提交表单
  async onSubmit() {
    if (this.data.submitting) return

    const { name, phone, matter, selectedDate, selectedStartTime, selectedEndTime } = this.data.form
    
    if (!name.trim()) {
      Toast({ context: this, selector: '#emergency-toast', message: '请填写姓名' })
      return
    }
    if (!/^1\d{10}$/.test(phone)) {
      Toast({ context: this, selector: '#emergency-toast', message: '请输入有效的 11 位手机号' })
      return
    }
    if (!matter.trim()) {
      Toast({ context: this, selector: '#emergency-toast', message: '请填写预约事项' })
      return
    }
    if (!selectedDate) {
      Toast({ context: this, selector: '#emergency-toast', message: '请选择预约日期' })
      return
    }
    if (!selectedStartTime) {
      Toast({ context: this, selector: '#emergency-toast', message: '请选择开始时间' })
      return
    }
    if (!selectedEndTime) {
      Toast({ context: this, selector: '#emergency-toast', message: '请选择结束时间' })
      return
    }
    
    // 验证结束时间必须晚于开始时间
    if (this.compareTime(selectedStartTime, selectedEndTime) >= 0) {
      Toast({ context: this, selector: '#emergency-toast', message: '结束时间必须晚于开始时间' })
      return
    }

    this.setData({ submitting: true })

    try {
      wx.showLoading({ title: '提交中', mask: true })
      
      const res = await wx.cloud.callFunction({
        name: 'reservation',
        data: {
          action: 'create',
          payload: {
            type: 'emergency',
            name: name.trim(),
            phone: phone.trim(),
            matter: matter.trim(),
            date: selectedDate,
            startTime: selectedStartTime,
            endTime: selectedEndTime
          }
        }
      })

      if (!res.result?.success) {
        throw new Error(res.result?.error || '预约失败')
      }

      Toast({ context: this, selector: '#emergency-toast', icon: 'success', message: '预约提交成功', duration: 2000 })
      wx.hideLoading()
      this.setData({ submitting: false })
      
      setTimeout(() => {
        // 跳转到预约记录页面
        wx.redirectTo({ url: '/pages/reservation/list/index' })
      }, 2000)
    } catch (error) {
      wx.hideLoading()
      this.setData({ submitting: false })
      Toast({
        context: this,
        selector: '#emergency-toast',
        icon: 'error',
        message: (error as Error).message || '提交失败，请稍后重试'
      })
    }
  },

  prefillForm(profile: Record<string, any>) {
    const updates: Record<string, any> = {}
    if (!this.data.form.name && profile.nickname) {
      updates['form.name'] = profile.nickname
    }
    if (Object.keys(updates).length) {
      this.setData(updates)
    }
  }
})
