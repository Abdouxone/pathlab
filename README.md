# Pathlab Studio

A React, Tailwind CSS, and Three.js teaching application for shortest paths, currency exchange, and arbitrage. The Currency Exchange workspace replaces Transportation & Logistics. The original Shortest Path Explorer remains accessible from the workspace navigation.

## Run and verify

Requires Node.js 18+.

```sh
npm install
npm run dev
npm test
npm run check:ui
npm run build
```

Vite prints the local URL. The production build is written to `dist/`. The UI smoke check renders React on the server to verify initial content, controls, amounts, text encoding, and IDs; it does not exercise WebGL or replace browser testing.

## Currency Exchange

The workspace starts with simulated educational rates:

| Exchange | Rate | Balance after conversion |
| --- | ---: | ---: |
| EUR → USD | 1.10 | $1,100.00 |
| USD → GBP | 0.80 | £880.00 |
| GBP → EUR | 1.15 | €1,012.00 |

Initial capital is €1,000. The default round trip returns a theoretical €12 profit (+1.2%). Every result is computed from the current rates. There is no live market feed, backend, or database.

- Edit any exchange rate to recalculate the network, financial summary, and all three algorithm runs. Rates must be between 0.0001 and 1,000.
- Adjust the fee with the slider (0–2%) or numeric input (0–99.99%). Fees apply on **every** conversion: `effectiveRate = rate × (1 − feePercent / 100)`. The break-even fee link sets the fee at or just above the threshold, removing the opportunity. At 0.5%, the default round trip loses money.
- Drag the 3D scene to orbit, scroll to zoom, or select a currency label/medallion to focus it. Switch to **Graph** to inspect logarithmic edge weights.
- **Play presentation** enters native fullscreen when supported, with an expanded-layout fallback. The seven scenes last 32 seconds at 1×: introduction, initial capital, three conversions, algorithm execution, and the result. The animation automatically switches to the mathematical graph during the algorithm chapter.
- Play/pause, replay, scrub, jump between chapters, or change playback speed. Escape or the close button exits presentation. Presentation playback and the algorithm inspector have separate controls.
- In the inspector, select an algorithm, run or step through individual operations, scrub execution, and shuffle the random vertex order. The source stays EUR while any of the six vertex permutations is allowed.
- Expand **Compare algorithms** for statistics computed from complete runs on the current input. No performance improvements are fabricated.

### Presenting the 3D explanation

The presentation uses a dedicated explanation panel beside the scene in fullscreen, and below it in the workspace. Text and financial calculations have their own space. Camera poses use eased, time-based keyframes: pause holds an exact composition, and scrubbing back to a time returns to the same view.

The currencies and their connections morph into the mathematical graph without rebuilding the WebGL renderer. Metallic faces become graph nodes, platforms fade, exchange rates become logarithmic weights, and the actual relaxation and detection operations appear beside the graph. Projected labels avoid the currency faces and one another using their measured sizes.

For a university presentation, enable **Pause to explain**. Playback stops at each chapter and at the three algorithm teaching points: transform rates, relax edges, and verify the cycle. **Continue** resumes the animation to the next teaching point; **Next** jumps directly to it. Normal continuous playback still lasts 32 seconds at 1×. In fullscreen, Space plays or pauses and the arrow keys navigate teaching points when focus is on the presentation surface. Pause and drag the scene to inspect it; resume to restore the directed camera.

The explanation recalculates with the current rates and fees. It describes both profitable and unprofitable outcomes and distinguishes one-round-trip profit from unbounded shortest paths.

### On a phone

The workspace uses a single column, a two-column financial summary, and native algorithm and chapter selectors. The scene has its own responsive viewport; explanations use their natural height instead of a fixed caption box. Playback controls sit directly below the scene, with larger touch targets. Rate and fee fields use a decimal keyboard and 16px input text.

In portrait presentation mode, the scene and playback controls remain visible while the explanation scrolls in its own panel. Landscape places the explanation beside the scene. Both native fullscreen and the expanded fallback respect the dynamic browser height and device safe areas. On very short scenes, the explanation supplies rate and weight details so floating labels do not crowd the currencies. Swipe vertically to scroll; drag sideways to orbit when paused. Coarse-pointer devices use a lower pixel-ratio cap to reduce GPU work.

### Mathematics and execution

For each directed edge, `weight = −Math.log(effectiveRate)`. Minimizing the sum of these weights maximizes the product of effective rates. A net rate above 1 gives a negative edge; a negative edge alone does not establish arbitrage. A cycle with negative total weight gives a rate product above 1.

The generic `executeGraph` engine in `src/algorithms.js` shares the original explorer's forward/backward sweep schedule. Both Bellman–Ford variants execute up to `V − 1` passes, followed by a genuine detection pass. It records each check, reconstructs a reachable negative cycle through predecessor edges, and propagates `−Infinity` to all affected vertices. Unreachable cycles do not affect the result. Comparisons use a numerical tolerance of `1e-12` in logarithmic weights to avoid false positives from floating-point roundoff at break-even.

| Statistic | Meaning |
| --- | --- |
| Relax attempts | Edge relaxation attempts in the main algorithm passes |
| Updates | Successful relaxations during those passes |
| Passes / selections | Completed Bellman–Ford passes or Dijkstra vertex selections |
| Cycle checks | Checks in the separate final Bellman–Ford detection pass |

Detection-pass checks are not included in the main-pass relaxation count. The comparison reports both, including all termination work. In this three-node negative cycle, both Bellman–Ford variants use six relaxation attempts and three detection checks. A different order can change the successful-update count without reducing attempts. Randomization is not guaranteed to be faster.

Bellman–Ford variants have `O(VE)` worst-case complexity. Dijkstra is blocked whenever a negative edge exists, even if fees have removed arbitrage. With all nonnegative weights it executes normally. Its actual implementation uses linear vertex selection, with `O(V² + E)` complexity.

The financial summary is a **single-round-trip projection**. A reachable negative cycle means affected shortest paths have no finite solution; the displayed €12 is not a finite shortest-path optimum. This illustrative model does not include spreads, limited liquidity, or execution risk.

### Rendering and accessibility

The scene uses procedural, metallic medallions; instanced edge milling; a locally generated room environment; one 1024px shadow map; a capped 1.6 device pixel ratio; and 30fps rendering. No images or fonts are downloaded. Three.js geometries, materials, textures, environment maps, instanced buffers, controls, observers, listeners, and animation frames are disposed on unmount. Hidden tabs pause playback progression and rendering work.

If WebGL fails, the scene falls back to a labeled mathematical graph. Reduced-motion preferences remove caption animation, hold the presentation camera still, and replace moving capital with discrete positions. Rate inputs, timeline controls, currency focus buttons, and comparison disclosure work with the keyboard. Financial values use tabular numerals. Typography uses the existing SF-style native system stack.

### Main files

- `src/CurrencyExchange.jsx`: workspace, rate editor, summary, timeline, inspector, comparison.
- `src/CurrencyScene.jsx`: procedural Three.js scene and SVG mathematical graph.
- `src/currency.js`: exchange calculations, fees, formatting, random permutations, and presentation state.
- `src/presentation.js`: deterministic camera shots, graph morph, algorithm timing, guided playback, and explanation text.
- `src/PresentationStory.jsx`: scene explanations, live conversion equations, algorithm operations, and final results.
- `src/sceneLabels.js`: projected-label placement around the medallions.
- `src/mobile.css`: phone layout, touch controls, and portrait/landscape presentation grids.
- `src/algorithms.js`: preserved explorer implementation plus the generic execution engine with cycle detection.
- `src/currency.test.js`: financial and algorithm correctness tests.
- `src/presentation.test.js`: camera framing and continuity, guided stops, scene explanations, algorithm timing, and label placement.

## Original Shortest Path Explorer

Select **Shortest paths** in the sidebar. Its four-vertex example, algorithms, 2D/3D graph, negative-weight toggle, shuffle, stepper, timeline, and enlarged presentation are retained.

The initial order S,A,B,C is favorable to the randomized sweep. With the negative A → B edge, Dijkstra finalizes B too early and returns C = 4 instead of 3. Disable the negative edge to see it succeed. The original graph is acyclic; its comparison measures checks until correct distances first appear and excludes termination, as described in that workspace. The Currency Exchange comparison instead reports complete execution statistics.

The randomized sweep is a teaching implementation, not a complete reproduction of the paper's optimizations. Reference: [Bannister & Eppstein (2012)](https://arxiv.org/abs/1111.5414).
#   r a n d o m i z e d - b e l l m a n - f o r d  
 
#   p a t h l a b  
 