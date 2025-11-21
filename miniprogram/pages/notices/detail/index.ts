import Toast from 'tdesign-miniprogram/toast/index'

interface HighlightItem {
  id: string
  title: string
  description: string
}

interface ScheduleItem {
  time: string
  title: string
  desc: string
}

interface AttachmentItem {
  id: string
  name: string
  size: string
  type: 'pdf' | 'ppt' | 'docx'
}

interface FaqItem {
  id: string
  question: string
  answer: string
}

interface RecommendItem {
  id: string
  title: string
  datetime: string
  cover: string
}

interface NoticeDetail {
  id: string
  title: string
  subTitle: string
  cover: string
  tags: string[]
  category: string
  datetime: string
  location: string
  locationInfo?: {
    latitude: number
    longitude: number
    name: string
    address: string
  }
  organizer: string
  target: string
  capacity: number
  booked: number
  summary: string
  highlights: HighlightItem[]
  schedule: ScheduleItem[]
  attachments: AttachmentItem[]
  faqs: FaqItem[]
  recommend: RecommendItem[]
}

const notices: Record<string, NoticeDetail> = {
  'event-001': {
    id: 'event-001',
    title: 'AI 创新大会 · 深圳站',
    subTitle: '洞察生成式 AI 最前沿趋势，附实战工作坊',
    cover: 'https://tdesign.gtimg.com/miniprogram/images/swiper1.png',
    tags: ['报名中', '人气TOP'],
    category: '技术峰会',
    datetime: '2025-12-12（周五）14:00 - 18:00',
    location: '深圳 · 南山区科兴科学园 国际会议中心 A2',
    locationInfo: {
      latitude: 22.54554,
      longitude: 113.94902,
      name: '科兴科学园 国际会议中心',
      address: '深圳市南山区科苑路 15 号'
    },
    organizer: '未来科技实验室 · 深圳市科技协会',
    target: '对 AI 应用与行业落地感兴趣的产品、研发、运营从业者',
    capacity: 200,
    booked: 156,
    summary:
      '大会设置主论坛 + 圆桌对话 + 手把手实战工作坊，帮助参会者完整了解 AI 技术在不同行业的落地策略，并提供与导师面对面交流的机会。',
    highlights: [
      {
        id: 'highlight-1',
        title: '重量级嘉宾阵容',
        description: '邀请来自大模型厂商、头部互联网公司、创新创业团队的 8 位嘉宾，分享落地经验与实战案例。'
      },
      {
        id: 'highlight-2',
        title: '沉浸式工作坊',
        description: '提供 3 小时生成式 AI 应用设计实战课程，从提示工程、评估体系到业务接入一站式梳理。'
      },
      {
        id: 'highlight-3',
        title: '独家资料包',
        description: '参会即可获取「AI 项目实战模板」「合规清单」「落地案例集」等资料，帮助团队快速复用。'
      }
    ],
    schedule: [
      { time: '13:30', title: '签到入场', desc: '现场签到、领取资料、自由交流，展区开放体验 AI 创意 Demo。' },
      { time: '14:00', title: '主论坛', desc: '主题演讲《模型能力与业务协同》，洞察行业趋势与监管动态。' },
      { time: '15:30', title: '圆桌对谈', desc: '企业代表、科研学者、创业者共话落地挑战与最佳实践。' },
      { time: '16:30', title: '实战工作坊', desc: '分组完成业务场景拆解、提示词调优、效果评估与复盘。' },
      { time: '18:00', title: '自由交流', desc: '结识伙伴、预约导师 1v1 咨询，领取大会伴手礼。' }
    ],
    attachments: [
      { id: 'file-1', name: '大会日程.pdf', size: '2.4MB', type: 'pdf' },
      { id: 'file-2', name: 'AI 实战模版.pptx', size: '6.8MB', type: 'ppt' },
      { id: 'file-3', name: '合作伙伴指南.docx', size: '1.2MB', type: 'docx' }
    ],
    faqs: [
      {
        id: 'faq-1',
        question: '是否可以更换参会人？',
        answer: '活动开始前 24 小时可在「我的预约」中修改参会人信息；现场需出示身份证件核验。'
      },
      {
        id: 'faq-2',
        question: '现场是否提供停车位？',
        answer: '园区提供收费停车位，数量有限，建议优先选择地铁蛇口线高新园站步行 8 分钟到达。'
      },
      {
        id: 'faq-3',
        question: '无法到场是否可以观看直播？',
        answer: '大会提供加密直播链接，报名成功后将在活动前一天推送至预约手机号。'
      }
    ],
    recommend: [
      {
        id: 'event-004',
        title: '青年志愿者 · 海边净滩行动',
        datetime: '2025-12-15 09:30',
        cover: 'https://tdesign.gtimg.com/miniprogram/images/card2.png'
      },
      {
        id: 'event-005',
        title: '创作者工作坊 · 声音表达力',
        datetime: '2025-12-10 10:00',
        cover: 'https://tdesign.gtimg.com/miniprogram/images/example1.png'
      }
    ]
  },
  'event-002': {
    id: 'event-002',
    title: '校园公开课 · UX 体验分享',
    subTitle: '双讲师带来 30+ 真实案例拆解，含直播课件下载',
    cover: 'https://tdesign.gtimg.com/miniprogram/images/swiper2.png',
    tags: ['线上直播'],
    category: '线上公开课',
    datetime: '2025-12-13（周六）19:30 - 21:30',
    location: '线上直播（预约后获取观看链接）',
    organizer: '设计星球 · TDesign 社区',
    target: '大专院校学生、UX 初级从业者、跨界转岗设计师',
    capacity: 500,
    booked: 320,
    summary:
      '公开课从用户研究、信息架构、视觉落地三个维度串联项目流程，附带作业点评与实习机会推荐。报名后可下载课程资料并加入学员社群。',
    highlights: [
      {
        id: 'highlight-1',
        title: '三大模块系统梳理',
        description: '以企业真实项目「校园招聘平台」为例，拆解调研计划、旅程地图、原型迭代全过程。'
      },
      {
        id: 'highlight-2',
        title: '导师在线答疑',
        description: '课后开放 45 分钟问答环节，收集学员问题并给出岗位准备建议。'
      }
    ],
    schedule: [
      { time: '19:20', title: '直播开场', desc: '进入直播间，下载资料包，完成签到问卷。' },
      { time: '19:30', title: '模块一：研究与洞察', desc: '如何设计调研问卷、进行访谈并形成洞察报告。' },
      { time: '20:15', title: '模块二：体验设计', desc: '从 IA 到交互稿的关键交付件与协作方式。' },
      { time: '21:00', title: '模块三：视觉与交付', desc: '中台设计体系拆解，落地视觉规范。' },
      { time: '21:30', title: '作业布置 & Q&A', desc: '发布课后作业与提交方式，导师在线答疑。' }
    ],
    attachments: [
      { id: 'file-1', name: '课程资料包.zip', size: '24MB', type: 'pdf' }
    ],
    faqs: [
      {
        id: 'faq-1',
        question: '直播回放多久有效？',
        answer: '直播结束后 48 小时内即可回看，下载资料包不限次数。'
      }
    ],
    recommend: [
      {
        id: 'event-003',
        title: '志愿者公益营 · 城市巡回计划',
        datetime: '2025-12-20 08:00',
        cover: 'https://tdesign.gtimg.com/miniprogram/images/card4.png'
      }
    ]
  }
}

Page({
  data: {
    notice: {} as NoticeDetail,
    activeHighlightIds: [] as string[],
    activeFaqIds: [] as string[],
    reminderEnabled: false,
    progressPercentage: 0
  },

  onLoad(options: Record<string, string | undefined>) {
    const id = options?.id || 'event-001'
    const notice = notices[id] || notices['event-001']
    const defaultHighlight = notice.highlights?.[0]?.id
    const progress = notice.capacity > 0 ? Math.min(100, Math.round((notice.booked / notice.capacity) * 100)) : 0
    this.setData({
      notice,
      reminderEnabled: false,
      activeHighlightIds: defaultHighlight ? [defaultHighlight] : [],
      activeFaqIds: [],
      progressPercentage: progress
    })
  },

  onBack() {
    wx.navigateBack({ delta: 1 })
  },

  onReminderChange(e: WechatMiniprogram.CustomEvent<{ value: boolean }>) {
    this.setData({ reminderEnabled: e.detail.value })
    Toast({ context: this, selector: '#detail-toast', message: e.detail.value ? '已订阅活动提醒' : '已关闭活动提醒' })
  },

  onHighlightChange(e: WechatMiniprogram.CustomEvent<{ value: string[] }>) {
    this.setData({ activeHighlightIds: e.detail.value })
  },

  onFaqChange(e: WechatMiniprogram.CustomEvent<{ value: string[] }>) {
    this.setData({ activeFaqIds: e.detail.value })
  },

  onClickReserve() {
    wx.navigateTo({ url: '/pages/reservation/portal/index' })
  },

  onClickContribution() {
    wx.navigateTo({ url: '/pages/contribution/index' })
  },

  onOpenLocation() {
    const info = this.data.notice?.locationInfo
    if (!info) {
      Toast({ context: this, selector: '#detail-toast', message: '活动为线上场次，无需到场' })
      return
    }
    wx.openLocation({
      latitude: info.latitude,
      longitude: info.longitude,
      name: info.name,
      address: info.address,
      scale: 16
    })
  },

  onPreviewAttachment(e: WechatMiniprogram.TouchEvent) {
    const { id } = e.currentTarget.dataset
    const file = this.data.notice?.attachments?.find((item) => item.id === id)
    if (file) {
      Toast({ context: this, selector: '#detail-toast', message: `已加入下载队列：${file.name}` })
    }
  },

  onNavigateRecommend(e: WechatMiniprogram.TouchEvent) {
    const { id } = e.currentTarget.dataset
    if (!id) return
    wx.navigateTo({ url: `/pages/notices/detail/index?id=${id}` })
  },

  onShareAppMessage() {
    const notice = this.data.notice
    return {
      title: notice.title,
      path: `/pages/notices/detail/index?id=${notice.id}`,
      imageUrl: notice.cover
    }
  }
})

