# Data processing flow

This note describes how [processData.js](../src/lib/processData.js) turns league JSON into match results, group series, and graph data.

## When the functions run

`dataCollection` is built when the `processData.js` module is evaluated. It processes each league-season JSON record separately. Each record calls `CalculateLeagueResult`, which calls `ExtendMatchData` once per match and passes the previous extended match to the next call. `partitionResultToSortedGroups` runs only after the entire league has been calculated, once per league-season record per module instance. Route navigation and graph metric changes reuse the stored `resByGp`; a reload, server/client module instance, or development hot reload can evaluate the module again.

```mermaid
flowchart TD
    A["processData.js loads league JSON"] --> B["For each league-season record"]
    B --> C["CalculateLeagueResult(raw)"]
    C --> D["First pass: ExtendMatchData for each match<br/>with the previous extended match"]
    D --> E["Second pass: assigned league points,<br/>accumulated points and ranks"]
    E --> F["partitionResultToSortedGroups(extData)<br/>once for this record"]
    E --> G["extractSummaryFromLeagueResExt(extData)"]
    F --> H["Store complete resByGp in dataCollection"]
    H --> I["Main page: preserve pending-match columns"]
    H --> J["データ推移: resultOnlySeriesData selects<br/>recorded match positions"]
    J --> K["seriesFromResult builds the selected graph"]
```

`resultOnlySeriesData` filters copies of the existing group arrays and their `mPts` arrays. It does not call `partitionResultToSortedGroups` again or remove pending matches from the data used by the main page.

## Inside `ExtendMatchData`

```mermaid
flowchart TD
    A["rawMatch + leaguePlayers + previous match"] --> B["Shallow-copy rawMatch;<br/>default missing mPts to an empty object"]
    B --> C["ShortJPDate; classify as RESULT,<br/>TT_ONLY, or NONE using hasTT when needed"]
    C --> D["initResultTypeAndExtendMatchPoint:<br/>process FC, Abema, and MC records;<br/>convert ranks through rankToCount"]
    D --> E["Validate shimeiNum or rankToLP array;<br/>count players and active groups"]
    E --> F{"Has shimeiNum or rank?"}
    F -- No --> G["Set result arrays to empty"]
    F -- Yes --> H["Sum point-category counts<br/>for each group"]
    H --> I{"Has shimeiNum?"}
    I -- Yes --> J["Rank shimei counts and differences;<br/>calculate totals; add shimeiNum to totalCount;<br/>accumulate shimei from previous match"]
    I -- No --> L["Carry previous accumulated shimei<br/>or initialize zeroes"]
    J --> M["Use supplied rank, or rank totalCount<br/>with shimei as tie-breaker"]
    L --> M
    M --> N["Convert rank to league points;<br/>calculate provisional accumPt;<br/>mark groups needing assigned points"]
    G --> O["Default guestIdx and guestResults"]
    N --> O
    O --> P{"Guests and a match record?"}
    P -- Yes --> Q["Extract guest counts and FC points;<br/>rank guests; build guestResults"]
    P -- No --> R["Return extended match"]
    Q --> R
```

The principal calculations are:

| Stage            | Data produced                                                                                                                                                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Point categories | `initResultTypeAndExtendMatchPoint` reads FC, Abema, and MC. Recorded votes or counts can call `rankDiffAssign`; ranks are converted to `count` through `rankToCount`. It also records whether each category is absent, configured without results, or has results. |
| Group counts     | `totalCount[i]` starts as the sum of available category points for group `i`. If `shimeiNum` exists, its value is added.                                                                                                                                            |
| Rankings         | `rankDiffAssign` calls `rank` and `diffFromRanked`. Without an explicit `rawMatch.rank`, `refinedRankFromTotalCount` ranks by `totalCount`, breaking ties with `shimeiNum`.                                                                                         |
| League points    | `getLPt` maps the match rank through `rankToLP` when present; `accumPt` initially adds the previous match's accumulated points. `assignedLP` marks groups that need points assigned for matches before they joined.                                                 |
| Guests           | When guests and results exist, guest entries are taken from the portion after active league players and converted into `guestResults`.                                                                                                                              |

`ExtendMatchData` returns provisional match data. `CalculateLeagueResult` then finds the last match with a rank, calculates points assigned to groups that joined later, recomputes accumulated league points and rankings, and uses accumulated `shimeiNum` to resolve ties in the final ranking.

`partitionResultToSortedGroups` changes the orientation from **one record per match** to **one series per group**. For example, match counts `[10, 20]` and `[15, 25]` become group series `[10, 15]` and `[20, 25]` before the groups are sorted by their latest accumulated rank.

The copy at the start of `ExtendMatchData` is shallow. `initResultTypeAndExtendMatchPoint` mutates nested `mPts` records. The function does not rearrange timetable slots; it reads the timetable to classify a match without results. `refineTT` and `getGuestIdx` are not called by `ExtendMatchData`.
