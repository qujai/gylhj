import Toast from 'tdesign-miniprogram/toast/index'
import { getCachedProfile, oneTapLogin } from '../../../utils/auth'

Page({
  data: {
    form: {
      name: '',
      phone: '',
      matter: '', // 预约事项
      selectedDate: '', // 选中的日期 YYYY-MM-DD
      selectedTimeSlot: null as { start: string; end: string; id: string } | null // 选中的时间段
    },
    // 日历相关
    currentDate: '',
    weekDates: [] as Array<{ date: string; day: string; label: string; available: boolean }>,
    selectedDateIndex: -1,
    // 时间段列表
    timeSlots: [] as Array<{ id: string; start: string; end: string; remaining: number; status: 'available' | 'full' | 'ended' }>,
    slotsLoading: false,
    submitting: false,
    userProfile: null as Record<string, any> | null
  },

  onLoad() {
    try {
      const today = new Date()
      const dateStr = this.formatDate(today)
      this.setData({ currentDate: dateStr })
      this.initWeekDates(dateStr)
      this.loadTimeSlots(dateStr)
      
      const cached = getCachedProfile()
      if (cached?.profile) {
        this.setData({ userProfile: cached.profile })
        this.prefillForm(cached.profile)
      }
    } catch (error) {
      console.error('页面加载错误:', error)
    }
  },

  onShow() {
    // 页面显示时检查是否需要更新日期
    this.refreshWeekDatesIfNeeded()
  },

  // 格式化日期为 YYYY-MM-DD
  formatDate(date: Date): string {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  },

  // 初始化一周的日期
  initWeekDates(baseDateStr: string) {
    const baseDate = new Date(baseDateStr)
    this.initWeekDatesWithBaseDate(baseDate)
  },

  // 基于指定日期初始化一周的日期
  initWeekDatesWithBaseDate(baseDate: Date) {
    const weekDates: Array<{ date: string; day: string; label: string; available: boolean }> = []
    const weekDays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
    
    for (let i = -3; i <= 3; i++) {
      const date = new Date(baseDate)
      date.setDate(baseDate.getDate() + i)
      const dateStr = this.formatDate(date)
      const dayIndex = date.getDay() === 0 ? 6 : date.getDay() - 1
      const isPast = date < new Date(new Date().setHours(0, 0, 0, 0))
      
      weekDates.push({
        date: dateStr,
        day: weekDays[dayIndex],
        label: `${date.getMonth() + 1}/${date.getDate()}`,
        available: !isPast
      })
    }
    
    // 找到当前日期或最近的可选日期索引
    const today = new Date()
    const todayStr = this.formatDate(today)
    let selectedIndex = weekDates.findIndex(d => d.date === todayStr)
    if (selectedIndex === -1) {
      selectedIndex = weekDates.findIndex(d => d.available)
    }
    
    this.setData({ 
      weekDates,
      selectedDateIndex: selectedIndex >= 0 ? selectedIndex : -1,
      'form.selectedDate': selectedIndex >= 0 ? weekDates[selectedIndex].date : ''
    })
    
    if (selectedIndex >= 0) {
      this.loadTimeSlots(weekDates[selectedIndex].date)
    }
  },

  // 检查并刷新日期（如果需要）
  refreshWeekDatesIfNeeded() {
    const today = new Date()
    const todayStr = this.formatDate(today)
    const weekDates = this.data.weekDates
    
    // 检查当前日期是否在显示的日期范围内
    const todayInRange = weekDates.some(d => d.date === todayStr)
    
    // 如果当前日期不在范围内，重新初始化
    if (!todayInRange) {
      const firstDate = weekDates[0]?.date
      const lastDate = weekDates[weekDates.length - 1]?.date
      
      if (firstDate && lastDate && (todayStr < firstDate || todayStr > lastDate)) {
        const currentSelectedDate = this.data.form.selectedDate
        this.initWeekDatesWithBaseDate(today)
        
        // 如果之前选中的日期还在新的一周内，保持选中
        const newWeekDates = this.data.weekDates
        const stillInRange = newWeekDates.findIndex(d => d.date === currentSelectedDate)
        if (stillInRange >= 0 && newWeekDates[stillInRange].available) {
          this.setData({
            selectedDateIndex: stillInRange,
            'form.selectedDate': currentSelectedDate
          })
          this.loadTimeSlots(currentSelectedDate)
        }
      }
    }
  },

  // 选择日期
  onDateTap(e: WechatMiniprogram.TouchEvent) {
    const index = e.currentTarget.dataset.index
    const date = this.data.weekDates[index]
    if (!date || !date.available) return
    
    this.setData({ 
      selectedDateIndex: index,
      'form.selectedDate': date.date,
      'form.selectedTimeSlot': null
    })
    this.loadTimeSlots(date.date)
  },

  // 加载时间段
  async loadTimeSlots(dateStr: string) {
    this.setData({ slotsLoading: true, timeSlots: [] })
    try {
      // 从云函数获取时间段配置
      const res = await wx.cloud.callFunction({
        name: 'reservation',
        data: {
          action: 'getDailyTimeSlots',
          date: dateStr
        }
      })
      
      if (!res.result?.success) {
        throw new Error(res.result?.error || '获取时间段失败')
      }
      
      const { enabled, timeSlots } = res.result.data || {}
      
      if (!enabled || !timeSlots || timeSlots.length === 0) {
        this.setData({ 
          timeSlots: [], 
          slotsLoading: false 
        })
        Toast({
          context: this,
          selector: '#daily-toast',
          icon: 'none',
          message: '该日期暂未开放预约'
        })
        return
      }
      
      this.setData({ 
        timeSlots: timeSlots.filter((slot: any) => slot.status !== 'disabled'),
        slotsLoading: false 
      })
    } catch (error: any) {
      this.setData({ slotsLoading: false })
      console.error('加载时间段失败:', error)
      Toast({
        context: this,
        selector: '#daily-toast',
        icon: 'error',
        message: error?.message || '加载时间段失败'
      })
    }
  },

  // 选择时间段
  onTimeSlotTap(e: WechatMiniprogram.TouchEvent) {
    const index = e.currentTarget.dataset.index
    const slot = this.data.timeSlots[index]
    if (!slot || slot.status !== 'available') return
    
    this.setData({
      'form.selectedTimeSlot': {
        start: slot.start,
        end: slot.end,
        id: slot.id
      }
    })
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

  // 提交表单
  async onSubmit() {
    if (this.data.submitting) return

    const { name, phone, matter, selectedDate, selectedTimeSlot } = this.data.form
    
    if (!name.trim()) {
      Toast({ context: this, selector: '#daily-toast', message: '请填写姓名' })
      return
    }
    if (!/^1\d{10}$/.test(phone)) {
      Toast({ context: this, selector: '#daily-toast', message: '请输入有效的 11 位手机号' })
      return
    }
    if (!matter.trim()) {
      Toast({ context: this, selector: '#daily-toast', message: '请填写预约事项' })
      return
    }
    if (!selectedDate) {
      Toast({ context: this, selector: '#daily-toast', message: '请选择预约日期' })
      return
    }
    if (!selectedTimeSlot) {
      Toast({ context: this, selector: '#daily-toast', message: '请选择预约时间段' })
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
            type: 'daily',
            name: name.trim(),
            phone: phone.trim(),
            matter: matter.trim(),
            date: selectedDate,
            startTime: selectedTimeSlot.start,
            endTime: selectedTimeSlot.end,
            timeSlotId: selectedTimeSlot.id
          }
        }
      })

      if (!res.result?.success) {
        throw new Error(res.result?.error || '预约失败')
      }

      Toast({ context: this, selector: '#daily-toast', icon: 'success', message: '预约提交成功', duration: 2000 })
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
        selector: '#daily-toast',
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

