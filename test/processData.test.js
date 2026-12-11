import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server;
let CalculateLeagueResult;

before(async () => {
	server = await createServer({
		configFile: false,
		server: { middlewareMode: true, hmr: false, watch: null }
	});
	({ CalculateLeagueResult } = await server.ssrLoadModule('/src/lib/processData.js'));
});

after(async () => {
	await server?.close();
});

test('preserves recorded MC points after migrating League 2 to ranks', async () => {
	const raw = JSON.parse(
		await readFile(new URL('../src/lib/data/league2/2026_L2.json', import.meta.url), 'utf8')
	);
	const { matches } = CalculateLeagueResult(raw);
	assert.deepEqual(
		matches.filter((match) => match.mPts.MC).map((match) => match.mPts.MC.count),
		[
			[3, 1, null, null, null, null, null, 2, null, null, null, null],
			[1, null, null, null, null, null, null, 2, null, 3, null, null, null]
		]
	);
});

test('identifies a timetable-only match missing player-count data', () => {
	assert.throws(
		() =>
			CalculateLeagueResult({
				league: 3,
				season: 2026,
				groups: ['a'],
				matches: [
					{
						date: '2026-12-11',
						venue: 'Test venue',
						timetable: [{ group: 'a', time: ['1430', '1455'], tokuten: ['after', ''] }]
					}
				]
			}),
		/Match 2026-12-11: expected shimeiNum or rankToLP to be an array/
	);
});

for (const { name, mc, expectedCount, expectedRank } of [
	{
		name: 'converts MC ranks to points while preserving unranked groups',
		mc: { rank: [1, 3, null, 2], rankToCount: [3, 2, 1], info: 'MC: test' },
		expectedCount: [3, 1, null, 2],
		expectedRank: [1, 3, null, 2]
	},
	{
		name: 'ranks MC votes and applies custom points including null and zero',
		mc: { vote: [40, 10, 30, 20], rankToCount: [10, 5, null, 0] },
		expectedCount: [10, 0, 5, null],
		expectedRank: [1, 4, 2, 3]
	}
]) {
	test(name, () => {
		const { matches } = CalculateLeagueResult({
			league: 2,
			season: 2026,
			groups: ['a', 'b', 'c', 'd'],
			assignLPWeight: 0.7,
			matches: [
				{
					date: '2026-11-15',
					rankToLP: [10, 5, 3, 1],
					shimeiNum: [100, 100, 100, 100],
					mPts: { MC: mc }
				}
			]
		});
		assert.deepEqual(matches[0].mPts.MC.count, expectedCount);
		assert.deepEqual(matches[0].mPts.MC.rank, expectedRank);
		assert.equal(matches[0].hasResults.MC, 2);
		assert.equal(matches[0].mPts.MC.info, mc.info);
		assert.ok(matches[0].totalCount.every(Number.isFinite));
	});
}

for (const { name, guests, shimeiNum, expected } of [
	{
		name: 'ignores guests without shimei records',
		guests: ['guest-a', 'guest-b'],
		shimeiNum: [100, 50],
		expected: [150, null]
	},
	{
		name: 'counts recorded guest shimei separately from main groups',
		guests: ['guest-a', 'guest-b'],
		shimeiNum: [100, 50, 30, 20],
		expected: [150, 50]
	},
	{
		name: 'ignores missing entries when only some guests have shimei records',
		guests: ['guest-a', 'guest-b'],
		shimeiNum: [100, 50, 30],
		expected: [150, 30]
	},
	{
		name: 'treats a recorded zero as available guest shimei data',
		guests: ['guest-a'],
		shimeiNum: [100, 50, 0],
		expected: [150, 0]
	},
	{
		name: 'treats null guest entries as unavailable shimei data',
		guests: ['guest-a', 'guest-b'],
		shimeiNum: [100, 50, null, null],
		expected: [150, null]
	},
	{
		name: 'handles an empty guest list',
		guests: [],
		shimeiNum: [100, 50],
		expected: [150, null]
	},
	{
		name: 'preserves totals for matches without guests',
		shimeiNum: [100, 50],
		expected: [150, null]
	},
	{
		name: 'handles guests in a match with rankings but no shimei data',
		guests: ['guest-a', 'guest-b'],
		expected: undefined
	}
]) {
	test(name, () => {
		const { matches } = CalculateLeagueResult({
			league: 1,
			season: 2026,
			groups: ['main-a', 'main-b'],
			assignLPWeight: 0.7,
			matches: [
				{
					date: '2026-09-29',
					rankToLP: [10, 5],
					...(guests ? { guests } : {}),
					...(shimeiNum ? { shimeiNum } : { rank: [1, 2] })
				}
			]
		});

		assert.deepEqual(matches[0].shimeiTotal, expected);
		assert.deepEqual(matches[0].totalRank, [1, 2]);
	});
}
