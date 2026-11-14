<script>
	import { onMount, tick } from 'svelte';
	import { dataCollection } from '$lib/processData.js';

	const leagueLabel = ['決勝リーグ', 'League 1', 'League 2', '入替戦', '昇格戦'];

	let selectedSeriesIdx = $state(1);
	let selectedSeasonIndex = $state(0);
	let selectedMatchIndex = $state(0);
	let abemaInputMode = $state('');
	let includeMC = $state(false);
	let shimeiValues = $state([]);
	let mcInfoValue = $state('');
	let fcRankSelections = $state([]);
	let abemaVoteValues = $state([]);
	let abemaRankSelections = $state([]);
	let mcRankSelections = $state([]);
	/** @type {Partial<Record<'FC' | 'Abema' | 'MC', (number | null)[]>>} */
	let rankToCountOverrides = $state({});
	let editingPoints = $state('');
	let rankToCountDraft = $state([]);
	let rankEditor = $state(null);
	let editorTrigger;
	let result = $state(null);
	let displayGroupOrder = $state([]);
	let draggedGroupIndex = $state(null);
	let dragOverGroupIndex = $state(null);

	let seriesData = $derived(
		Object.values(dataCollection)
			.map((sGroup) => sGroup[selectedSeriesIdx])
			.filter(Boolean)
			.sort((a, b) => b.season - a.season)
	);
	let selectedSeriesSeasons = $derived(seriesData.map(({ season }) => season) ?? []);
	let selectedSeason = $derived(seriesData[selectedSeasonIndex] ?? null);
	let matchList = $derived((selectedSeason?.extData?.matches ?? []).toReversed());
	let selectedMatch = $derived(matchList[selectedMatchIndex] ?? null);
	let groups = $derived(selectedSeason?.extData?.groups ?? []);
	let fcRankToCount = $derived(
		rankToCountOverrides.FC ?? selectedMatch?.mPts?.FC?.rankToCount ?? []
	);
	let abemaRankToCount = $derived(
		rankToCountOverrides.Abema ?? selectedMatch?.mPts?.Abema?.rankToCount ?? []
	);
	let mcRankToCount = $derived(
		rankToCountOverrides.MC ?? selectedMatch?.mPts?.MC?.rankToCount ?? [3, 2, 1]
	);
	let isEditingPoints = $derived(editingPoints !== '');
	let includeAbema = $derived(abemaInputMode !== '');
	let displayRows = $derived(
		(displayGroupOrder.length === groups.length
			? displayGroupOrder
			: groups.map((_, index) => index)
		)
			.filter((originalIndex) => groups[originalIndex] !== undefined)
			.map((originalIndex) => ({ group: groups[originalIndex], originalIndex }))
	);

	function resetInputs() {
		shimeiValues = new Array(groups.length).fill('');
		fcRankSelections = new Array(groups.length).fill('');
		mcInfoValue = '';
		abemaVoteValues = new Array(groups.length).fill('');
		abemaRankSelections = new Array(groups.length).fill('');
		mcRankSelections = new Array(groups.length).fill('');
		rankToCountOverrides = {};
		editingPoints = '';
		rankToCountDraft = [];
		displayGroupOrder = groups.map((_, index) => index);
		draggedGroupIndex = null;
		dragOverGroupIndex = null;
		result = null;
	}

	onMount(resetInputs);

	function handleSeriesChange() {
		selectedSeasonIndex = 0;
		selectedMatchIndex = 0;
		resetInputs();
	}

	function handleSeasonChange() {
		selectedMatchIndex = 0;
		resetInputs();
	}

	function handleMatchChange() {
		resetInputs();
	}

	function setShimeiValue(index, event) {
		const nextValue = event.target.value.replace(/\D/g, '');
		shimeiValues[index] = nextValue;
		shimeiValues = [...shimeiValues];
	}

	function setAbemaVoteValue(index, event) {
		const nextValue = event.target.value.replace(/\D/g, '');
		abemaVoteValues[index] = nextValue;
		abemaVoteValues = [...abemaVoteValues];
	}

	function setAbemaInputMode(mode, event) {
		abemaInputMode = event.target.checked ? mode : '';
		result = null;
	}

	async function editRankToCount(label, mapping, event) {
		editorTrigger = event.currentTarget;
		editingPoints = label;
		rankToCountDraft = Array.from({ length: Math.max(groups.length, mapping.length) }, (_, index) =>
			String(mapping[index] ?? '')
		);
		draggedGroupIndex = null;
		dragOverGroupIndex = null;
		result = null;
		await tick();
		rankEditor?.focus();
	}

	async function closeRankToCount() {
		editingPoints = '';
		rankToCountDraft = [];
		await tick();
		editorTrigger?.focus();
	}

	function applyRankToCount() {
		rankToCountOverrides = {
			...rankToCountOverrides,
			[editingPoints]: rankToCountDraft.map((value) => (value === '' ? null : Number(value)))
		};
		result = null;
		closeRankToCount();
	}

	function handleGroupDragStart(originalIndex, event) {
		draggedGroupIndex = originalIndex;
		event.dataTransfer.effectAllowed = 'move';
		event.dataTransfer.setData('text/plain', String(originalIndex));
	}

	function handleGroupDragOver(originalIndex, event) {
		event.preventDefault();
		dragOverGroupIndex = originalIndex;
		event.dataTransfer.dropEffect = 'move';
	}

	function handleGroupDrop(originalIndex, event) {
		event.preventDefault();

		if (draggedGroupIndex === null || draggedGroupIndex === originalIndex) {
			dragOverGroupIndex = null;
			return;
		}

		const nextOrder = displayRows.map((row) => row.originalIndex);
		const fromIndex = nextOrder.indexOf(draggedGroupIndex);
		const toIndex = nextOrder.indexOf(originalIndex);

		if (fromIndex === -1 || toIndex === -1) {
			draggedGroupIndex = null;
			dragOverGroupIndex = null;
			return;
		}

		const [movedGroupIndex] = nextOrder.splice(fromIndex, 1);
		nextOrder.splice(toIndex, 0, movedGroupIndex);
		displayGroupOrder = nextOrder;
		draggedGroupIndex = null;
		dragOverGroupIndex = null;
	}

	function handleGroupDragEnd() {
		draggedGroupIndex = null;
		dragOverGroupIndex = null;
	}

	function submitForm() {
		result = {
			shimeiNum: shimeiValues.map((value) => Number(value))
		};

		const mPts = {};
		let hasMPts = false;

		if (fcRankToCount.length > 0) {
			// FC rank points are now part of mPts
			mPts.FC = {
				rankToCount: fcRankToCount,
				rank: fcRankSelections.map((value) => (value === '' ? null : Number(value)))
			};
			hasMPts = true;
		}

		if (includeAbema) {
			mPts.Abema =
				abemaInputMode === 'rank'
					? {
							rankToCount: abemaRankToCount,
							rank: abemaRankSelections.map((value) => (value === '' ? null : Number(value)))
						}
					: {
							rankToCount: abemaRankToCount,
							vote: abemaVoteValues.map((value) => Number(value))
						};
			hasMPts = true;
		}

		if (includeMC) {
			mPts.MC = {
				rankToCount: mcRankToCount,
				rank: mcRankSelections.map((value) => (value === '' ? null : Number(value)))
			};
			if (mcInfoValue !== '') {
				mPts.MC.info = mcInfoValue;
			}
			hasMPts = true;
		}

		if (hasMPts) {
			result.mPts = mPts;
		}
	}

	let isFormComplete = $derived(
		!isEditingPoints &&
			groups.length > 0 &&
			shimeiValues.length === groups.length &&
			shimeiValues.every((value) => value !== '') &&
			(fcRankToCount.length === 0 ||
				(fcRankSelections.length === groups.length && fcRankSelections.every((v) => v !== ''))) &&
			(!includeAbema ||
				(abemaRankToCount.length > 0 &&
					(abemaInputMode === 'rank'
						? abemaRankSelections.length === groups.length &&
							abemaRankSelections.every((v) => v !== '')
						: abemaVoteValues.length === groups.length))) && // If Abema is included, ensure array length matches
			(!includeMC || mcRankSelections.length === groups.length) // MC ranks may be left blank
	);

	// Custom formatter to flatten arrays into a single line after stringifying
	let resultString = $derived(
		result
			? JSON.stringify(result, null, 2).replace(/\[\s+([\s\S]*?)\s+\]/g, (match, content) => {
					return `[${content.replace(/\n\s+/g, ' ')}]`;
				})
			: ''
	);
</script>

<section class="page-shell">
	<h1>Match Input Builder</h1>

	<div class="form-row">
		<label for="series-select">Select data series</label>
		<select
			id="series-select"
			bind:value={selectedSeriesIdx}
			onchange={handleSeriesChange}
			disabled={isEditingPoints}
		>
			{#each leagueLabel as lb, idx (lb)}
				<option value={idx}>{lb}</option>
			{/each}
		</select>
	</div>

	{#if seriesData.length > 1}
		<div class="form-row">
			<label for="season-select">Select season</label>
			<select
				id="season-select"
				bind:value={selectedSeasonIndex}
				onchange={handleSeasonChange}
				disabled={isEditingPoints}
			>
				{#each selectedSeriesSeasons as season, index (season)}
					<option value={index}>
						{leagueLabel[selectedSeriesIdx]} - season {season}
					</option>
				{/each}
			</select>
		</div>
	{/if}

	{#if matchList.length > 0}
		<div class="form-row">
			<label for="match-select">Select match</label>
			<select
				id="match-select"
				bind:value={selectedMatchIndex}
				onchange={handleMatchChange}
				disabled={isEditingPoints}
			>
				{#each matchList as match, index (index)}
					<option value={index}>
						{match.shortdate ?? match.date} - {match.venue ?? 'Unknown venue'}
					</option>
				{/each}
			</select>
		</div>
	{:else}
		<p class="notice">No matches available for the selected data series.</p>
	{/if}

	{#if selectedMatch}
		<h2>Group Inputs for {leagueLabel[selectedSeriesIdx]} (season {selectedSeason.season})</h2>

		{#if isEditingPoints}
			<section class="rank-editor" aria-labelledby="rank-editor-heading">
				<h3 id="rank-editor-heading" tabindex="-1" bind:this={rankEditor}>
					{editingPoints} rank points
				</h3>
				<p class="notice">
					Set the points for each rank. Blank fields are saved as null. Group inputs are paused
					until you apply or cancel.
				</p>
				<div class="rank-fields">
					{#each rankToCountDraft as value, index (index)}
						<label>
							Rank {index + 1}
							<input
								type="text"
								inputmode="numeric"
								pattern="[0-9]*"
								{value}
								oninput={(event) => {
									rankToCountDraft[index] = event.currentTarget.value.replace(/\D/g, '');
								}}
								placeholder="null"
							/>
						</label>
					{/each}
				</div>
				<div class="editor-actions">
					<button type="button" class="primary" onclick={applyRankToCount}>Apply rank points</button
					>
					<button type="button" class="secondary" onclick={closeRankToCount}>Cancel</button>
				</div>
			</section>
		{/if}

		<fieldset
			class="main-inputs"
			disabled={isEditingPoints}
			aria-label="Group inputs"
			oninput={() => {
				result = null;
			}}
		>
			<div class="options-row">
				<label>
					<input
						type="checkbox"
						checked={abemaInputMode === 'vote'}
						disabled={abemaInputMode === 'rank'}
						onchange={(event) => setAbemaInputMode('vote', event)}
					/>
					Abema vote
				</label>
				<label>
					<input
						type="checkbox"
						checked={abemaInputMode === 'rank'}
						disabled={abemaInputMode === 'vote'}
						onchange={(event) => setAbemaInputMode('rank', event)}
					/>
					Abema rank
				</label>
				<label>
					<input type="checkbox" bind:checked={includeMC} /> Include MC rank
				</label>
			</div>

			<table class="input-table">
				<thead>
					<tr>
						<th>Group</th>
						<th>shimeiNum</th>
						<th>
							FC rank points
							<button
								type="button"
								class="edit-points"
								onclick={(event) => editRankToCount('FC', fcRankToCount, event)}
								>Edit FC points</button
							>
						</th>
						{#if includeAbema}
							<th>
								{abemaInputMode === 'rank' ? 'Abema rank' : 'Abema votes'}
								<button
									type="button"
									class="edit-points"
									onclick={(event) => editRankToCount('Abema', abemaRankToCount, event)}
									>Edit Abema points</button
								>
							</th>
						{/if}
						{#if includeMC}
							<th>
								MC rank
								<button
									type="button"
									class="edit-points"
									onclick={(event) => editRankToCount('MC', mcRankToCount, event)}
									>Edit MC points</button
								>
								<input
									type="text"
									bind:value={mcInfoValue}
									placeholder="MC Info"
									size="10"
									maxlength="10"
									class="mc-info-input"
									aria-label="MC info"
								/>
							</th>
						{/if}
					</tr>
				</thead>
				<tbody>
					{#each displayRows as { group, originalIndex } (originalIndex)}
						<tr
							draggable={!isEditingPoints}
							class:dragging={draggedGroupIndex === originalIndex}
							class:drag-over={dragOverGroupIndex === originalIndex &&
								draggedGroupIndex !== originalIndex}
							aria-grabbed={draggedGroupIndex === originalIndex}
							title="Drag to reorder display rows"
							ondragstart={(event) => handleGroupDragStart(originalIndex, event)}
							ondragover={(event) => handleGroupDragOver(originalIndex, event)}
							ondrop={(event) => handleGroupDrop(originalIndex, event)}
							ondragend={handleGroupDragEnd}
						>
							<th>{group}</th>
							<td>
								<input
									type="text"
									inputmode="numeric"
									pattern="[0-9]*"
									value={shimeiValues[originalIndex]}
									aria-label={`${group} shimei`}
									oninput={(event) => setShimeiValue(originalIndex, event)}
									placeholder="0"
								/>
							</td>
							<td>
								<select
									bind:value={fcRankSelections[originalIndex]}
									aria-label={`${group} FC rank`}
									disabled={fcRankToCount.length === 0}
								>
									<option value="" disabled selected hidden>Select rank</option>
									{#each fcRankToCount as count, idx (idx)}
										<option value={idx + 1}>{count ?? '—'} ({idx + 1}位)</option>
									{/each}
								</select>
							</td>
							{#if includeAbema}
								<td>
									{#if abemaInputMode === 'rank'}
										<select
											bind:value={abemaRankSelections[originalIndex]}
											aria-label={`${group} Abema rank`}
											disabled={abemaRankToCount.length === 0}
										>
											<option value="" disabled selected hidden>Select rank</option>
											{#each abemaRankToCount as count, idx (idx)}
												<option value={idx + 1}>{count ?? '—'} ({idx + 1}位)</option>
											{/each}
										</select>
									{:else}
										<input
											type="text"
											inputmode="numeric"
											pattern="[0-9]*"
											value={abemaVoteValues[originalIndex]}
											aria-label={`${group} Abema votes`}
											oninput={(event) => setAbemaVoteValue(originalIndex, event)}
											placeholder="0"
										/>
									{/if}
								</td>
							{/if}
							{#if includeMC}
								<td>
									<select
										bind:value={mcRankSelections[originalIndex]}
										aria-label={`${group} MC rank`}
									>
										<option value="">No rank</option>
										{#each mcRankToCount as count, idx (idx)}
											<option value={idx + 1}>{count ?? '—'} ({idx + 1}位)</option>
										{/each}
									</select>
								</td>
							{/if}
						</tr>
					{/each}
				</tbody>
			</table>

			<button class="primary" onclick={submitForm} disabled={!isFormComplete}>
				Build arrays
			</button>
		</fieldset>

		{#if result}
			<section class="result-box">
				<h3>Result</h3>
				<pre>{resultString}</pre>
			</section>
		{/if}
	{/if}
</section>

<style>
	.page-shell {
		padding: 1rem;
		max-width: 900px;
	}

	.form-row {
		margin-bottom: 1rem;
		display: grid;
		gap: 0.5rem;
	}

	label {
		font-weight: 600;
	}

	select,
	input[type='text'] {
		width: 100%;
		padding: 0.5rem;
		border: 1px solid var(--color-border-light);
		border-radius: 6px;
		font-size: 1rem;
		background: var(--color-bg-primary);
		color: var(--color-text);
	}

	select:focus,
	input[type='text']:focus {
		border-color: var(--color-border-strong);
		outline: 1px solid var(--color-border-strong);
	}

	input[type='checkbox'] {
		accent-color: var(--color-theme-1);
	}

	input::placeholder {
		color: var(--color-text-muted);
	}

	.options-row {
		margin: 1rem 0;
		display: flex;
		flex-wrap: wrap;
		gap: 2rem;
	}

	.main-inputs {
		border: 0;
		padding: 0;
		margin: 0;
		min-width: 0;
		overflow-x: auto;
	}

	.main-inputs:disabled {
		opacity: 0.55;
	}

	.main-inputs:disabled .input-table tbody tr {
		cursor: default;
	}

	.rank-editor {
		padding: 1rem;
		border: 1px solid var(--color-border-strong);
		border-radius: 8px;
		background: var(--color-bg-2);
	}

	.rank-editor h3 {
		margin-top: 0;
	}

	.rank-fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(6rem, 1fr));
		gap: 0.75rem;
	}

	.rank-fields label {
		display: grid;
		gap: 0.35rem;
	}

	.rank-fields input {
		box-sizing: border-box;
		min-width: 0;
	}

	.editor-actions {
		display: flex;
		gap: 0.75rem;
		margin-top: 1rem;
	}

	.editor-actions .primary {
		margin-top: 0;
	}

	.edit-points,
	.secondary {
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--color-border-strong);
		border-radius: 6px;
		background: var(--color-bg-primary);
		color: var(--color-text);
		cursor: pointer;
	}

	.edit-points {
		display: block;
		margin-top: 0.5rem;
		font-size: 0.8rem;
	}

	.mc-info-input {
		margin-top: 0.5rem;
	}

	.input-table {
		width: auto;
		border-collapse: collapse;
		margin: 1rem 0;
	}

	.input-table th,
	.input-table td {
		border: 1px solid var(--color-border-light);
		padding: 0.75rem;
		text-align: left;
	}
	.input-table td input[type='text'],
	.input-table td select {
		box-sizing: border-box; /* Fix for input fields overflowing column width */
	}

	.input-table td input[inputmode='numeric'] {
		width: 5.5rem;
		box-sizing: border-box;
	}

	.input-table th {
		background: var(--color-bg-2);
	}

	.input-table tbody tr {
		cursor: move;
	}

	.input-table tbody tr.dragging {
		opacity: 0.55;
	}

	.input-table tbody tr.drag-over th,
	.input-table tbody tr.drag-over td {
		border-top-color: var(--color-border-strong);
	}

	.primary {
		margin-top: 1rem;
		padding: 0.75rem 1.25rem;
		border: 1px solid var(--color-border-strong);
		background: var(--color-theme-1);
		color: var(--color-border-strong);
		border-radius: 6px;
		cursor: pointer;
	}

	.primary:disabled {
		border-color: var(--color-border);
		background: var(--color-bg-2);
		color: var(--color-text-muted);
		cursor: not-allowed;
		opacity: 1;
	}

	.result-box {
		margin-top: 1rem;
		padding: 1rem;
		background: var(--color-bg-2);
		color: var(--color-text);
		border-radius: 8px;
		font-family:
			ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New',
			monospace;
	}

	.notice {
		color: var(--color-text-muted);
		font-size: 0.95rem;
	}
</style>
