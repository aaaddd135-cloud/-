import { describe, expect, it } from 'vitest';
import { QUOTE_DISMISS_MS, QUOTES } from './quotes';

describe('pet quotes', () => {
  it('keeps exactly the ten approved selectable quotes', () => {
    expect(QUOTES).toHaveLength(10);
    expect(new Set(QUOTES)).toHaveLength(10);
    expect(QUOTES).toEqual([
      '我就是GOD', '杀个蛋，戒了', '下课我要去约会', '今天吃馒头，明天吃大渔铁板烧后天之间吃满汉全席', '我还卷了',
      '我现在不近女色', '打个胶先', '所有信科数模就我的奖最多最高，所有信科数模就我奖最废', '别卷了', '没你卷',
    ]);
  });
  it('uses the required 6.5 second bubble timeout', () => expect(QUOTE_DISMISS_MS).toBe(6500));
});
