import assert from 'node:assert/strict';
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
