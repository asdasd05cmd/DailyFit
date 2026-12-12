import type { BodyStatusLog } from '../types/dailyfit'
import type { WeatherSnapshot } from './weather'

export interface WorkoutGuide {
  warmup: string[]
  core: string[]
  cooldown: string[]
  safetyTip: string
}

export interface WorkoutRecommendation {
  id: string
  title: string
  environment: 'indoor' | 'outdoor'
  durationMin: number
  estimatedCalories: number
  intensityLabel: string
  reason: string
  guide: WorkoutGuide
}

const DEFAULT_SAFETY_TIP =
  '本运动建议仅供日常健康锻炼参考，不构成医疗或康复诊断；运动中如出现关节刺痛、头晕或胸闷，请立即停止并休息。'

/**
 * 结合实时天气与最新身体状态，生成 2 个今日推荐运动方案（区分室内 / 室外）
 */
export function generateWorkoutRecommendations(
  weather: WeatherSnapshot | null,
  latestStatus?: BodyStatusLog,
): WorkoutRecommendation[] {
  const energy = latestStatus?.energyLevel ?? 4
  const tags = latestStatus?.moodTags ?? []
  const isFatigued =
    energy <= 2 || tags.includes('睡眠不足') || tags.includes('轻度疲劳')
  const isSore = tags.includes('肌肉酸痛')

  const temp = weather?.temperatureC
  const isOutdoorOk = weather ? weather.isOutdoorFriendly : true
  const isCold = temp !== undefined && temp < 8
  const isHot = temp !== undefined && temp > 30

  // 情况 1：精力偏低或肌肉酸痛 -> 以温和恢复为主
  if (isFatigued || isSore) {
    const recoveryReason = isSore
      ? '检测到近期有肌肉酸痛，优先安排低冲击动态恢复，帮助放松紧绷肌群。'
      : '当前精力偏低或睡眠不足，建议选择温和舒缓的活动，避免过度消耗。'

    const indoorRecovery: WorkoutRecommendation = {
      id: 'indoor-mobility-recovery',
      title: '全身舒缓拉伸与呼吸放松',
      environment: 'indoor',
      durationMin: 20,
      estimatedCalories: 75,
      intensityLabel: '低强度恢复',
      reason: recoveryReason,
      guide: {
        warmup: [
          '原地轻松活动肩颈与手腕脚踝 3 分钟，保持自然深呼吸。',
          '猫牛式脊柱灵活 8–10 次，动作缓慢不憋气。',
        ],
        core: [
          '胸椎旋转与婴儿式放松各保持 45 秒，缓解久坐僵硬。',
          '泡沫轴或徒手轻柔拉伸股四头肌、臀大肌与小腿，每侧 40 秒。',
          '腹式呼吸练习 3 分钟（吸气 4 秒、呼气 6 秒）。',
        ],
        cooldown: ['仰卧抱膝左右轻摇 1 分钟，缓慢起身补充少量温水。'],
        safetyTip: DEFAULT_SAFETY_TIP,
      },
    }

    const secondOption: WorkoutRecommendation = isOutdoorOk
      ? {
          id: 'outdoor-easy-walk',
          title: '户外轻松散步',
          environment: 'outdoor',
          durationMin: 25,
          estimatedCalories: 110,
          intensityLabel: '低强度有氧',
          reason: weather
            ? `${weather.cityName}当前${weather.conditionLabel}（${weather.temperatureC}°C），适合饭后或傍晚轻度散步透气。`
            : '天气允许时，轻松步行能促进血液循环并舒缓疲劳。',
          guide: {
            warmup: [
              '出发前绕踝关节与摆腿 2 分钟。',
              isCold ? '气温偏低，注意穿戴防风外套保护膝盖与颈部。' : '保持自然步态，前 3 分钟放慢节奏。',
            ],
            core: [
              '以能轻松聊天的配速匀速步行 20 分钟，双臂自然摆动。',
              '保持目视前方、肩部放松，不低头看手机。',
            ],
            cooldown: ['最后 2 分钟放慢步速，回家后拉伸小腿后侧各 30 秒。'],
            safetyTip: DEFAULT_SAFETY_TIP,
          },
        }
      : {
          id: 'indoor-gentle-core',
          title: '室内低冲击核心激活',
          environment: 'indoor',
          durationMin: 18,
          estimatedCalories: 95,
          intensityLabel: '低强度激活',
          reason: weather
            ? `${weather.cityName}当前${weather.conditionLabel}（${weather.temperatureC}°C）不太适合户外，改在室内温和激活核心。`
            : '室内即可完成，不跳跃、对关节友好。',
          guide: {
            warmup: ['站立扩胸与骨盆前后倾各 2 分钟，唤醒腰腹控制感。'],
            core: [
              '臀桥 12 次 × 2 组（顶峰停顿 1 秒，感受臀部发力）。',
              '死虫式慢速交替伸展 10 次 × 2 组，下背贴紧垫面。',
              '靠墙静蹲 30 秒 × 2 组，膝盖朝向脚尖方向。',
            ],
            cooldown: ['仰卧扭转拉伸腰背每侧 30 秒。'],
            safetyTip: DEFAULT_SAFETY_TIP,
          },
        }

    return [indoorRecovery, secondOption]
  }

  // 情况 2：精力良好（>= 3 且无酸痛疲劳）
  const outdoorPlan: WorkoutRecommendation = isOutdoorOk
    ? {
        id: 'outdoor-tempo-run-walk',
        title: isHot ? '傍晚户外快走 / 间歇慢跑' : '户外匀速慢跑',
        environment: 'outdoor',
        durationMin: 30,
        estimatedCalories: 260,
        intensityLabel: '中等强度有氧',
        reason: weather
          ? `${weather.cityName}当前${weather.conditionLabel}（${weather.temperatureC}°C，风速 ${weather.windSpeedKmh} km/h），户外条件不错且今日精力充沛，适合有氧燃脂。`
          : '今日精力状态良好，适合安排 30 分钟户外有氧提升心肺。',
        guide: {
          warmup: [
            isCold
              ? '气温较低，延长热身至 6 分钟：高抬腿走、摆腿、肩绕环，待身体微微发热再开跑。'
              : '快走 3 分钟 + 踝膝关节热身 + 摆腿各 10 次。',
          ],
          core: [
            '保持微喘但能说短句的配速匀速慢跑 22 分钟（新手可采用“跑 3 分钟 + 走 1 分钟”循环）。',
            isHot
              ? '气温偏高，注意避开烈日时段并每 15 分钟小口补水。'
              : '步频轻快、落脚轻柔，避免跨大步冲击膝盖。',
          ],
          cooldown: [
            '放慢为慢走 3–5 分钟让心率平缓回落。',
            '拉伸小腿、大腿前侧与臀部，每组保持 30 秒。',
          ],
          safetyTip: DEFAULT_SAFETY_TIP,
        },
      }
    : {
        id: 'indoor-cardio-circuit',
        title: '室内无器械燃脂循环',
        environment: 'indoor',
        durationMin: 25,
        estimatedCalories: 220,
        intensityLabel: '中等强度有氧',
        reason: weather
          ? `${weather.cityName}当前${weather.conditionLabel}（${weather.temperatureC}°C）不适合户外运动，推荐室内高效循环训练。`
          : '室内即可完成的全身燃脂循环，不受天气限制。',
        guide: {
          warmup: ['原地踏步摆臂 2 分钟 + 开合跳（或无跳跃踏步开合）1 分钟 + 髋关节绕环。'],
          core: [
            '循环 3 轮（每动作 40 秒，休息 20 秒）：徒手深蹲、登山步（可放慢节奏）、高抬腿踏步、平板支撑。',
            '组间休息 60 秒，小口补充水分。',
          ],
          cooldown: ['原地慢走 2 分钟平复心率，拉伸大腿前侧、臀部与肩背各 30 秒。'],
          safetyTip: DEFAULT_SAFETY_TIP,
        },
      }

  const indoorStrengthPlan: WorkoutRecommendation = {
    id: 'indoor-bodyweight-strength',
    title: '室内全身自重力量训练',
    environment: 'indoor',
    durationMin: 25,
    estimatedCalories: 190,
    intensityLabel: '中高强度力量',
    reason: '搭配有氧穿插力量训练有助于保持肌肉量、提升基础代谢，在客厅垫子上即可完成。',
    guide: {
      warmup: ['肩颈绕环、扩胸运动、徒手半蹲 10 次，共 4 分钟。'],
      core: [
        '标准深蹲 15 次 × 3 组（下蹲吸气、起身呼气，核心收紧）。',
        '跪姿或标准俯卧撑 10–12 次 × 3 组。',
        '交替弓箭步每侧 10 次 × 2 组 + 平板支撑 40 秒 × 2 组。',
      ],
      cooldown: ['胸部靠墙拉伸、大腿前侧与下背婴儿式拉伸各 30 秒。'],
      safetyTip: DEFAULT_SAFETY_TIP,
    },
  }

  return [outdoorPlan, indoorStrengthPlan]
}
