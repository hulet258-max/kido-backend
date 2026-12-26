import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildFeed, filterForChild, rankRecommendations } from '../src/services/recommendationService';
import { samiProfile } from '../src/seed/demo';
import { seededVideos } from '../src/seed/videos';
import { isKidoAvailable } from '../src/services/scheduleService';

describe('age and content filtering', () => {
  it('never returns videos outside the child age range', () => {
    const child = structuredClone(samiProfile);
    const filtered = filterForChild(seededVideos, child, 16 * 60);
    assert.ok(filtered.every((v) => child.age >= v.minAge && child.age <= v.maxAge));
  });

  it('hides blocked categories', () => {
    const child = structuredClone(samiProfile);
    child.blockedCategories = ['sports'];
    const filtered = filterForChild(seededVideos, child, 16 * 60);
    assert.ok(filtered.every((v) => v.category !== 'sports'));
  });

  it('hides religious content when disabled', () => {
    const child = structuredClone(samiProfile);
    child.religiousContentEnabled = false;
    const filtered = filterForChild(seededVideos, child, 19 * 60);
    assert.ok(filtered.every((v) => !v.isReligious));
  });

  it('shuffles a new child differently for each seed', () => {
    const child = structuredClone(samiProfile);
    child.interestScores = {};
    const first = buildFeed(seededVideos, child, { minutesOfDay: 16 * 60, eventCount: 0, seed: 1 });
    const second = buildFeed(seededVideos, child, { minutesOfDay: 16 * 60, eventCount: 0, seed: 2 });
    assert.notDeepEqual(first.map((video) => video.id), second.map((video) => video.id));
    const again = buildFeed(seededVideos, child, { minutesOfDay: 16 * 60, eventCount: 0, seed: 1 });
    assert.deepEqual(again.map((video) => video.id), first.map((video) => video.id));
  });

  it('moves a practiced interest ahead after enough watching', () => {
    const child = structuredClone(samiProfile);
    for (const key of Object.keys(child.interestScores)) child.interestScores[key] = 10;
    child.interestScores.science = 99;
    child.interestScores.stories = 1;
    child.blockedCategories = [];
    const ranked = buildFeed(seededVideos, child, {
      minutesOfDay: 3 * 60,
      recentCategories: [],
      eventCount: 40,
      seed: 7,
    });
    const scienceIndex = ranked.findIndex((video) => video.category === 'science');
    const storiesIndex = ranked.findIndex((video) => video.category === 'stories');
    assert.ok(scienceIndex >= 0 && storiesIndex >= 0);
    assert.ok(scienceIndex < storiesIndex);
  });

  it('ranks science higher after a science interest bump', () => {
    const child = structuredClone(samiProfile);
    child.interestScores.science = 99;
    child.blockedCategories = [];
    const ranked = rankRecommendations(seededVideos, child, { minutesOfDay: 16 * 60, recentCategories: [] });
    assert.ok(ranked.length > 0);
    const scienceIndex = ranked.findIndex((v) => v.category === 'science');
    const musicIndex = ranked.findIndex((v) => v.category === 'music');
    if (scienceIndex >= 0 && musicIndex >= 0) {
      assert.ok(scienceIndex < musicIndex);
    }
  });

  it('school hours make KIDO unavailable', () => {
    assert.equal(isKidoAvailable(samiProfile, 10 * 60), false);
    assert.equal(isKidoAvailable(samiProfile, 16 * 60), true);
  });
});
