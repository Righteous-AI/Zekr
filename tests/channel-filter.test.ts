import { describe, expect, it } from 'vitest'

import { applyChannelPick, createQueuePlanner } from '../src/lib/queueFeed'
import type { ChannelRow, Reel } from '../src/types/reel'

const CH = ['UCaaaaaaaaaaaaaaaaaaaaaa', 'UCbbbbbbbbbbbbbbbbbbbbbb', 'UCcccccccccccccccccccccc']

const reel = (n: number, channelId: string): Reel => ({
  id: String(n).padStart(11, 'x'),
  platform: 'youtube',
  url: '',
  title: `t${n}`,
  channel: channelId,
  channelId,
  tags: [],
  categories: [],
  publishedAt: null,
  durationSec: null,
})

const rows: Reel[] = Array.from({ length: 90 }, (_, i) => reel(i, CH[i % 3]))
const channels: ChannelRow[] = CH.map((channelId) => ({ channelId, channel: channelId, handle: channelId, count: 30 }))

describe('channel filter', () => {
  it('null keeps every row and channel', () => {
    const out = applyChannelPick(rows, channels, null)
    expect(out.rows).toHaveLength(90)
    expect(out.channels).toHaveLength(3)
  })

  it('a pin keeps only that channel', () => {
    const out = applyChannelPick(rows, channels, CH[1])
    expect(out.rows.every((r) => r.channelId === CH[1])).toBe(true)
    expect(out.channels.map((c) => c.channelId)).toEqual([CH[1]])
  })

  it('a stale pin falls back to all channels instead of an empty feed', () => {
    expect(applyChannelPick(rows, channels, 'UCzzzzzzzzzzzzzzzzzzzzzz').rows).toHaveLength(90)
  })

  it('first window, endless batches and the all-shown reshuffle all stay on the pinned channel', () => {
    const scoped = applyChannelPick(rows, channels, CH[2])
    const planner = createQueuePlanner(scoped.rows, scoped.channels, { batchSize: 10 })
    let queue = planner.firstWindow(10)
    for (let i = 0; i < 12; i++) {
      queue = queue.concat(planner.extend(queue, queue.length - 1))
    }
    expect(queue.length).toBeGreaterThan(40)
    expect(queue.every((r) => r.channelId === CH[2])).toBe(true)
  })
})
