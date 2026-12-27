/**
 * Client half of `dshbetterchat` (ChatDSH).
 *
 * One first-class main panel (`main` key `chat`) reached through a top-level
 * Agent / Chat mode switch (`sidebar.session.action`) rather than a plugin
 * panel row. The same switch sits at the top of Chat's own left column, so the
 * two conversation surfaces read as peers; switching panels is the frame's own
 * panel switch — no overlay and no second window. Models come from the same
 * `remote.models.catalog()` the Agent pickers use, so a model configured once
 * serves both.
 *
 * A request carries only chat turns: no tools, no skills, no agent context.
 * Deep thinking, web search, and file attachments are explicit per-turn choices.
 */
window.__ModuleLoader__.load({
  id: 'dshbetterchat',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } = React

    const h = React.createElement

    /* __OPENUI_VENDOR__ */
    /* __OPENUI_CSS__ */
    /* __KATEX_CSS__ */
    const NS = 'dshChat'
    const PANEL_KEY = 'chat'
    const SIDEBAR_ID = 'dsh-chat-sidebar'
    const STORAGE_KEY = 'dsh-chat.v2'
    /** Left-column geometry: a separate key, so it survives conversation resets. */
    const LAYOUT_KEY = 'dsh-chat.layout.v1'
    /**
     * Left-column width contract, in px: the frame's own sidebar range, opened
     * up slightly at both ends, plus the width the conversation keeps before the
     * navigation column has to give way.
     */
    const SIDEBAR_DEFAULT = 280
    const SIDEBAR_MIN = 220
    const SIDEBAR_MAX = 460
    const SIDEBAR_MAIN_MIN = 360
    /**
     * Page width below which the navigation column cannot hold its own controls
     * beside a usable conversation, so it steps aside as if collapsed. The stored
     * width is untouched: the column returns when the page widens again.
     */
    const SIDEBAR_PAGE_MIN = SIDEBAR_MIN + SIDEBAR_MAIN_MIN
    /**
     * Agent <-> Chat hand-off timings.
     *
     * One move, in three layers. The host's column slide runs on its own
     * clock (300ms); the plugin washes the screen to the theme colour so
     * that the wash *ends* with that slide, swaps the panel under the opaque
     * wash, and dissolves the wash back over the incoming surface.
     *
     * The dissolve is one alpha blend of a single full-screen layer, and the
     * only things that move are the conversation column and the bars around
     * the transcript. The transcript itself never animates: in a long
     * conversation it is a large tree, and animating it as a whole would ask
     * the browser to keep the entire page as one composited texture.
     *
     * The two directions differ in one point that matters: on the way out the
     * Agent column has to *open*, and the host opens it by animating the
     * frame's grid columns. That animation re-lays-out the Agent view on
     * every frame, so it must not run while the wash is thinning — a
     * half-transparent page that reflows every frame reads as a flicker. The
     * exit therefore opens the column *before* the panel is swapped, while
     * the wash is still opaque, and the Agent view is already at its final
     * width when it appears.
     */
    const STAGE_WASH_MS = 130
    const STAGE_WASH_OUT_MS = 180
    /** How long before the column slide ends the wash begins. */
    const STAGE_WASH_LEAD_MS = 130
    /**
     * How long the exit's grid change is stepped rather than eased. The wash
     * covers it, so the step is never seen; it only has to be past the frame
     * that applied it.
     */
    const STAGE_TRACK_SETTLE_MS = 240
    /**
     * How long the exit waits for the panel swap to complete on the Agent
     side. The wait exists so the wash never lifts over the gap between the
     outgoing panel leaving and the incoming one arriving; it is bounded so a
     panel that never arrives cannot hold the hand-off — past this the wash
     lifts anyway, which is the old behaviour.
     */
    const STAGE_SWAP_TIMEOUT_MS = 1500
    /**
     * How long the Agent column takes to open on the exit, and on which curve.
     *
     * The host's own track takes 300ms on a symmetric curve: it starts slowly,
     * speeds up, then slows down again to a stop. That curve is right for a
     * column the reader is looking straight at, but the exit's column opens
     * while the eye is still on the surface that just appeared, and the slow
     * start makes the move read as a hesitation rather than as an arrival.
     *
     * The Chat side's settle uses the plugin's own decelerating curve: it
     * moves at once and glides to a stop. Opening the Agent column on the
     * same curve, over a shorter run, is what makes the two directions feel
     * like the same motion — which is the point of the comparison.
     */
    const STAGE_EXPAND_MS = 200
    /** The incoming column and the bars around the transcript slide into place. */
    const STAGE_SETTLE_MS = 280
    const STAGE_SETTLE_SHIFT_PX = 6
    const STAGE_SETTLE_COLUMN_PX = 14
    const STAGE_MOUNT_TIMEOUT_MS = 4000
    /**
     * How the Agent surface can be recognised from outside. The host's
     * conversation panel marks its own root with `data-phase` (hero, active
     * or settling), so its presence is the signal that the panel swap has
     * finished on the Agent side — the exit's counterpart to the Chat page's
     * own `[data-dsh-chat-page]` marker.
     *
     * Only the conversation root uses these three values, so they identify
     * the Agent surface without matching the composer or the connection
     * indicator, which carry their own `data-phase`.
     */
    const AGENT_PANEL_SELECTOR = '[data-phase="hero"], [data-phase="active"], [data-phase="settling"]'
    /**
     * Motion curves. Both are the host's own: the track curve the frame uses
     * when a column closes, and the decelerating curve the plugin uses
     * everywhere else. The column slide, the wash and the settle therefore
     * read as one system instead of three unrelated ones.
     */
    const STAGE_EASE_TRACK = 'var(--ds-ease-in-out, cubic-bezier(0.4, 0, 0.2, 1))'
    const STAGE_EASE_SETTLE = 'cubic-bezier(0.16, 1, 0.3, 1)'
    const STREAM_URL = 'api/dsh-chat.stream'
    const CATALOG_URL = 'api/dsh-chat.catalog'
    const FALLBACK_CONTEXT_WINDOW = 65_536
    const MAX_ATTACH_FILES = 4
    const MAX_ATTACH_CHARS = 64_000
    /** Largest file worth reading; anything longer is skipped without reading it. */
    const MAX_ATTACH_BYTES = 2_000_000
    /** What the file picker offers. Other files can still be dropped or pasted. */
    const ATTACH_ACCEPT = 'text/*,.txt,.md,.markdown,.mdx,.rst,.adoc,.tex,.json,.json5,.jsonc,.jsonl,.yaml,.yml,.toml,.ini,.cfg,.conf,.env,.properties,.xml,.html,.htm,.css,.scss,.less,.svg,.csv,.tsv,.log,.diff,.patch,.sql,.graphql,.gql,.js,.jsx,.mjs,.cjs,.ts,.tsx,.py,.pyi,.rb,.go,.rs,.java,.kt,.kts,.scala,.swift,.c,.h,.cc,.cpp,.hpp,.cs,.php,.pl,.pm,.lua,.r,.sh,.bash,.zsh,.fish,.ps1,.bat,.cmd,.make,.mk,.dockerfile,.vue,.svelte,.astro,.proto,.gradle,.sbt,.cmake'
    /** Whether the browser grows the composer by itself. */
    const GROWS_BY_CSS = typeof globalThis.CSS !== 'undefined' && typeof globalThis.CSS.supports === 'function'
      && globalThis.CSS.supports('field-sizing', 'content')
    /**
     * A stored version is a question plus every message that followed it, so an
     * edited turn can be switched back to with its reply and any later turns.
     * These caps only guard against a hand-edited or corrupted entry.
     */
    const MAX_STORED_VERSIONS = 60
    const MAX_STORED_TAIL = 400
    /** Cap on the per-conversation consumption ledger (a corrupt-entry guard). */
    const MAX_STORED_USAGE = 4000
    /** Bumped whenever a consumption record is written, in any conversation. */
    let usageRevision = 0
    /** Messages in one conversation at which the request limit is close enough to say so. */
    const LONG_CONVERSATION_MESSAGES = 360
    /** Token counters a provider usage report may carry. */
    const USAGE_FIELDS = [
      'inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'reasoningTokens', 'totalTokens',
    ]
    /**
     * Rich replies are opt-in. Web search may stay on: the model then cites the
     * sources it used as markdown links inside a text component, which the
     * library's own markdown renderer draws as clickable links, and the panel's
     * source list below the reply keeps working off the same `[n]` numbers.
     */
    const RICH_KEY = 'dsh-chat.rich.v1'
    /**
     * The official whale silhouette from DSH's own brand artwork (the shell's
     * favicon and sidebar mark use the same path). Kept as one constant so the
     * brand row, the empty state, the assistant avatar and the model picker all
     * draw the host's mark rather than a lookalike.
     */
    const WHALE_PATH = 'M48.8354 10.0479C48.3232 9.79199 48.1025 10.2798 47.8032 10.5278C47.7007 10.6079 47.6143 10.7119 47.5273 10.8076C46.7793 11.624 45.9048 12.1597 44.7622 12.0957C43.0923 12 41.666 12.5356 40.4058 13.8398C40.1377 12.2319 39.2476 11.272 37.8926 10.6558C37.1836 10.3359 36.4668 10.0156 35.9702 9.31982C35.6235 8.82373 35.5293 8.27197 35.356 7.72754C35.2456 7.3999 35.1353 7.06396 34.7651 7.00781C34.3633 6.94385 34.2056 7.2876 34.0479 7.57568C33.418 8.75195 33.1733 10.0479 33.1973 11.3599C33.2524 14.312 34.4736 16.6641 36.8999 18.3359C37.1758 18.5278 37.2466 18.7197 37.1597 19C36.9946 19.5757 36.7974 20.1357 36.624 20.7119C36.5137 21.0801 36.3486 21.1597 35.9624 21C34.6309 20.4321 33.481 19.5918 32.4644 18.5757C30.7393 16.8721 29.1792 14.9917 27.2334 13.52C26.7764 13.1758 26.3193 12.856 25.8467 12.5518C23.8618 10.584 26.1069 8.96777 26.627 8.77588C27.1704 8.57568 26.8159 7.8877 25.0591 7.896C23.3022 7.90381 21.6953 8.50391 19.647 9.30371C19.3477 9.42383 19.0322 9.51172 18.7095 9.58398C16.8501 9.22363 14.9199 9.14355 12.9033 9.37598C9.10596 9.80762 6.07275 11.6396 3.84326 14.7681C1.16455 18.5278 0.53418 22.7998 1.30664 27.2559C2.11768 31.9521 4.46582 35.8398 8.07373 38.8799C11.8159 42.0322 16.1255 43.5762 21.041 43.2803C24.0269 43.104 27.3516 42.6963 31.1016 39.4561C32.0469 39.936 33.0396 40.1279 34.686 40.272C35.9546 40.3921 37.1758 40.208 38.1211 40.0078C39.6021 39.688 39.4995 38.2881 38.9639 38.0322C34.623 35.9678 35.5762 36.8081 34.71 36.1279C36.9155 33.4639 40.2402 30.6958 41.54 21.728C41.6426 21.0161 41.5557 20.5679 41.54 19.9917C41.5322 19.6396 41.6108 19.5039 42.0049 19.4639C43.0923 19.3359 44.1479 19.0317 45.1167 18.4878C47.9292 16.9199 49.064 14.3438 49.3315 11.2559C49.3711 10.7837 49.3237 10.2959 48.8354 10.0479ZM24.3262 37.8398C20.1196 34.4639 18.0791 33.3521 17.2358 33.3999C16.4482 33.4482 16.5898 34.3682 16.7632 34.9678C16.9443 35.5601 17.1812 35.9683 17.5117 36.4878C17.7402 36.832 17.8979 37.3442 17.2832 37.728C15.9282 38.584 13.5728 37.4399 13.4624 37.3838C10.7207 35.7358 8.42822 33.5601 6.81348 30.584C5.25342 27.7197 4.34766 24.6479 4.19775 21.3677C4.1582 20.5757 4.38672 20.2959 5.15869 20.1519C6.17529 19.96 7.22314 19.9199 8.23926 20.0718C12.5327 20.7119 16.1885 22.6719 19.2529 25.7759C21.002 27.5439 22.3252 29.6558 23.6885 31.7202C25.1377 33.9121 26.6978 36 28.6831 37.7119C29.3843 38.312 29.9434 38.7681 30.479 39.104C28.8643 39.2881 26.1699 39.3281 24.3262 37.8398ZM26.3433 24.6001C26.3433 24.248 26.6191 23.9678 26.9658 23.9678C27.0444 23.9678 27.1152 23.9839 27.1782 24.0078C27.2651 24.04 27.3438 24.0879 27.4067 24.1602C27.5171 24.272 27.5801 24.4321 27.5801 24.6001C27.5801 24.9521 27.3042 25.2319 26.9575 25.2319C26.6108 25.2319 26.3433 24.9521 26.3433 24.6001ZM32.6064 27.8799C32.2046 28.0479 31.8027 28.1919 31.4165 28.208C30.8179 28.2397 30.1641 27.9922 29.8096 27.688C29.2583 27.2158 28.8643 26.9521 28.6987 26.1279C28.6279 25.7759 28.6675 25.2319 28.7305 24.9199C28.8721 24.248 28.7144 23.8159 28.2495 23.4238C27.8716 23.104 27.3911 23.0161 26.8633 23.0161C26.666 23.0161 26.4849 22.9277 26.3511 22.856C26.1304 22.7441 25.9492 22.4639 26.1226 22.1201C26.1777 22.0078 26.4458 21.7358 26.5088 21.688C27.2256 21.272 28.0527 21.4077 28.8169 21.7197C29.5259 22.0161 30.0615 22.5601 30.834 23.3281C31.6216 24.2559 31.7632 24.5117 32.2124 25.208C32.5669 25.752 32.8901 26.312 33.1104 26.9521C33.2446 27.3521 33.0713 27.6802 32.6064 27.8799Z'

    /**
     * The official "deepseek" letterforms, taken from the DSH shell's own brand
     * wordmark (`BrandWordmark` in dsh-client-ui-primitives), so the lockup is
     * the same artwork the Agent sidebar draws rather than the name set in the
     * UI font. The nine paths are the letters d-e-e-p-s-e-e-k in the wordmark's
     * own 24-unit-tall space; the viewBox keeps the wordmark's name origin
     * (x = 26, just right of the mark) and stops before the HARNESS badge
     * (x = 129.35), so mark-to-name spacing matches the shell's exactly.
     */
    const WORDMARK_VIEWBOX = { x: 26, width: 96, height: 24 }
    const WORDMARK_PATHS = [
      'M68.416 18.2447H67.0501V16.1272H68.416C69.2619 16.1272 70.1166 15.9163 70.6671 15.3304C71.2181 14.7444 71.426 13.8455 71.426 12.9471C71.426 12.0487 71.2268 11.1498 70.6671 10.5643C70.1083 9.97831 69.2619 9.76744 68.416 9.76744C67.5701 9.76744 66.7154 9.97831 66.1639 10.5643C65.6129 11.1503 65.4049 12.0487 65.4049 12.9471V21.6435H63.009V7.6582H65.4049V8.54883H65.8442C65.8918 8.49393 65.9394 8.44728 65.9875 8.40064C66.5871 7.85353 67.5049 7.6582 68.4072 7.6582C69.8212 7.6582 71.2341 8.00998 72.1607 8.98662C73.0868 9.96325 73.4143 11.4632 73.4143 12.9558C73.4143 14.4485 73.0785 15.9406 72.1607 16.925C71.2424 17.9094 69.8212 18.2457 68.416 18.2457V18.2447Z',
      'M31.9551 8.03497H33.3204V10.1525H31.9551C31.1087 10.1525 30.2545 10.3633 29.7035 10.9493C29.1525 11.5353 28.945 12.4342 28.945 13.3326C28.945 14.231 29.1447 15.1294 29.7035 15.7154C30.2623 16.3014 31.1087 16.5122 31.9551 16.5122C32.8015 16.5122 33.6562 16.3014 34.2072 15.7154C34.7582 15.1294 34.9657 14.231 34.9657 13.3326V4.62842H37.3611V18.6219H34.9657V17.7313H34.5264C34.4783 17.7857 34.4307 17.8329 34.3826 17.8795C33.7835 18.4261 32.8652 18.6219 31.9629 18.6219C30.5494 18.6219 29.136 18.2707 28.2099 17.294C27.2838 16.3174 26.9563 14.817 26.9563 13.3248C26.9563 11.8327 27.2916 10.34 28.2099 9.35561C29.136 8.37898 30.5494 8.03497 31.9551 8.03497Z',
      'M49.3786 13.1431V13.9948H42.9984V12.2996H47.2305C47.1348 11.6825 46.9113 11.1043 46.5119 10.682C45.9371 10.0727 45.0503 9.85409 44.1723 9.85409C43.2943 9.85409 42.4076 10.0727 41.8328 10.682C41.258 11.2913 41.05 12.2213 41.05 13.1435C41.05 14.0658 41.2575 15.003 41.8328 15.6046C42.4076 16.2061 43.2939 16.433 44.1723 16.433C45.0508 16.433 45.9371 16.2143 46.5119 15.6046C46.5916 15.5186 46.6635 15.4248 46.7354 15.331H49.0992C48.8918 16.0657 48.5643 16.7299 48.0691 17.2454C47.111 18.2531 45.6339 18.6205 44.1723 18.6205C42.7108 18.6205 41.2337 18.2609 40.2755 17.2454C39.3174 16.2299 38.9661 14.6828 38.9661 13.1435C38.9661 11.6043 39.3096 10.0494 40.2755 9.04168C41.242 8.03396 42.7108 7.66663 44.1723 7.66663C45.6339 7.66663 47.111 8.02618 48.0691 9.04168C49.0351 10.0572 49.3786 11.6043 49.3786 13.1435V13.1431Z',
      'M61.4045 13.1431V13.9948H55.0243V12.2996H59.2564C59.1602 11.6825 58.9372 11.1043 58.5378 10.682C57.963 10.0727 57.0762 9.85409 56.1982 9.85409C55.3202 9.85409 54.4335 10.0727 53.8587 10.682C53.2839 11.2913 53.0759 12.2213 53.0759 13.1435C53.0759 14.0658 53.2834 15.003 53.8587 15.6046C54.4335 16.2061 55.3202 16.433 56.1982 16.433C57.0762 16.433 57.963 16.2143 58.5378 15.6046C58.6179 15.5186 58.6894 15.4248 58.7608 15.331H61.1251C60.9171 16.0657 60.5897 16.7299 60.0945 17.2454C59.1364 18.2531 57.6593 18.6205 56.1982 18.6205C54.7372 18.6205 53.2596 18.2609 52.3014 17.2454C51.3432 16.2299 50.9919 14.6828 50.9919 13.1435C50.9919 11.6043 51.3355 10.0494 52.3014 9.04168C53.2678 8.03396 54.7367 7.66663 56.1982 7.66663C57.6598 7.66663 59.1364 8.02618 60.0945 9.04168C61.061 10.0572 61.4045 11.6043 61.4045 13.1435V13.1431Z',
      'M80.242 18.6214C81.7035 18.6214 83.1801 18.4105 84.1383 17.809C85.0965 17.2075 85.4482 16.2931 85.4482 15.3869C85.4482 14.4807 85.1042 13.5585 84.1383 12.9647C83.1801 12.371 81.703 12.1518 80.242 12.1518C79.6186 12.1518 79.0438 12.0658 78.6366 11.8394C78.2294 11.6047 78.0778 11.2534 78.0778 10.9017C78.0778 10.5499 78.2216 10.1908 78.6366 9.9639C79.0438 9.72921 79.6749 9.65147 80.2973 9.65147C80.9198 9.65147 81.5509 9.73747 81.9591 9.9639C82.3663 10.1986 82.5179 10.5499 82.5179 10.9017H84.9531C84.9531 9.99499 84.6421 9.07327 83.7719 8.47951C82.9017 7.88576 81.5679 7.66663 80.2424 7.66663C78.9169 7.66663 77.5837 7.8775 76.713 8.47951C75.8427 9.08104 75.5308 9.99499 75.5308 10.9017C75.5308 11.8083 75.8423 12.73 76.713 13.3238C77.5832 13.9176 78.9165 14.1367 80.2424 14.1367C80.929 14.1367 81.688 14.2227 82.1428 14.4491C82.5985 14.676 82.7579 15.0351 82.7579 15.3869C82.7579 15.7387 82.5985 16.0977 82.1428 16.3246C81.688 16.5511 80.9931 16.6371 80.3066 16.6371C79.62 16.6371 78.9169 16.5511 78.4694 16.3246C78.0224 16.0982 77.8543 15.7387 77.8543 15.3869H75.0435C75.0435 16.2935 75.3865 17.2153 76.3534 17.809C77.3194 18.4028 78.7809 18.6214 80.2424 18.6214H80.242Z',
      'M97.4733 13.1431V13.9948H91.0932V12.2996H95.3252C95.23 11.6825 95.006 11.1043 94.6071 10.682C94.0313 10.0727 93.1456 9.85409 92.2666 9.85409C91.3876 9.85409 90.5018 10.0727 89.927 10.682C89.3522 11.2913 89.1452 12.2213 89.1452 13.1435C89.1452 14.0658 89.3522 15.003 89.927 15.6046C90.5018 16.2061 91.3886 16.433 92.2666 16.433C93.1446 16.433 94.0313 16.2143 94.6071 15.6046C94.6863 15.5186 94.7587 15.4248 94.8301 15.331H97.1935C96.9855 16.0657 96.6585 16.7299 96.1639 17.2454C95.2057 18.2531 93.7281 18.6205 92.2666 18.6205C90.805 18.6205 89.3284 18.2609 88.3703 17.2454C87.4121 16.2299 87.0613 14.6828 87.0613 13.1435C87.0613 11.6043 87.4043 10.0494 88.3703 9.04168C89.3367 8.03396 90.806 7.66663 92.2666 7.66663C93.7272 7.66663 95.2057 8.02618 96.1639 9.04168C97.1298 10.0572 97.4729 11.6043 97.4729 13.1435L97.4733 13.1431Z',
      'M109.499 13.1431V13.9948H103.119V12.2996H107.351C107.256 11.6825 107.032 11.1043 106.632 10.682C106.057 10.0727 105.172 9.85409 104.293 9.85409C103.414 9.85409 102.528 10.0727 101.953 10.682C101.378 11.2913 101.17 12.2213 101.17 13.1435C101.17 14.0658 101.378 15.003 101.953 15.6046C102.528 16.2061 103.415 16.433 104.293 16.433C105.171 16.433 106.057 16.2143 106.632 15.6046C106.712 15.5186 106.784 15.4248 106.856 15.331H109.22C109.012 16.0657 108.685 16.7299 108.19 17.2454C107.231 18.2531 105.754 18.6205 104.293 18.6205C102.831 18.6205 101.355 18.2609 100.396 17.2454C99.4382 16.2299 99.0864 14.6828 99.0864 13.1435C99.0864 11.6043 99.4295 10.0494 100.396 9.04168C101.362 8.03396 102.832 7.66663 104.293 7.66663C105.754 7.66663 107.231 8.02618 108.19 9.04168C109.156 10.0572 109.499 11.6043 109.499 13.1435V13.1431Z',
      'M113.5 4.62817H111.104V18.6217H113.5V4.62817Z',
      'M117.589 12.8154L121.517 18.6208H118.554L114.625 12.8154L118.554 8.15088H121.517L117.589 12.8154Z',
    ]

    const en = {
      'panel.title': 'Chat',
      'mode.label': 'Chat and Agent',
      'mode.agent': 'Agent',
      'mode.chat': 'Chat',
      'mode.switchToAgent': 'Switch to Agent',
      'mode.switchToChat': 'Switch to Chat',
      'panel.nav': 'Chat navigation',
      'panel.newChat': 'New chat',
      // The button and the accessible names of its icon-only twins follow the
      // shell's own New Session wording; `panel.newChat` stays the title an
      // untitled conversation carries.
      'panel.newSession': 'New Session',
      'panel.newSessionLabel': 'New session',
      'panel.history': 'Conversations',
      'panel.historyEmpty': 'No conversations yet',
      'panel.historyPinned': 'Pinned',
      'panel.historyToday': 'Today',
      'panel.historyYesterday': 'Yesterday',
      'panel.historyWeek': 'Previous 7 days',
      'panel.historyEarlier': 'Earlier',
      'panel.pin': 'Pin conversation',
      'panel.unpin': 'Unpin conversation',
      'panel.rename': 'Rename conversation',
      'panel.deleteChat': 'Delete conversation',
      'panel.historySearch': 'Search conversations',
      'panel.historySearchClear': 'Clear search',
      'panel.historySearchEmpty': 'No conversation matches',
      'panel.historySearchCount': '{count} results',
      'panel.collapseSidebar': 'Collapse conversations',
      'panel.expandSidebar': 'Show conversations',
      'panel.resizeSidebar': 'Resize conversations',
      'panel.model': 'Model',
      'panel.modelLoading': 'Loading models…',
      'panel.modelEmpty': 'No model configured',
      'panel.modelEmptyHint': 'Add a provider under Settings → Models.',
      'panel.modelError': 'Could not load models: {message}',
      'panel.retry': 'Retry',
      'panel.effort': 'Reasoning effort',
      'panel.effortDefault': 'Default',
      'panel.effortOff': 'Off',
      'panel.effortMinimal': 'Minimal',
      'panel.effortLow': 'Low',
      'panel.effortMedium': 'Medium',
      'panel.effortHigh': 'High',
      'panel.effortMax': 'Max',
      'panel.deepThink': 'Deep thinking',
      'panel.deepThinkHint': 'Reason before answering. Slide to Off to turn it off.',
      'panel.emptyTitle': 'What can I help you with?',
      'panel.placeholder': 'Send a message…',
      'panel.placeholderStreaming': 'Replying… you can write the next message.',
      'panel.send': 'Send',
      'panel.stop': 'Stop',
      'panel.stopping': 'Stopping…',
      'panel.stopped': 'Stopped',
      'panel.leakedToolCall': 'The model wrote a tool call as text; it was hidden. Send the question again to retry.',
      'panel.copy': 'Copy',
      'panel.copied': 'Copied',
      'panel.copyCode': 'Copy code',
      'panel.wrapCode': 'Wrap long lines',
      'panel.edit': 'Edit',
      'panel.editSave': 'Save & resend',
      'panel.editCancel': 'Cancel',
      'panel.editHint': 'Replies after this message are regenerated; the old question and reply stay switchable.',
      'panel.versions': 'Version {index} of {total}',
      'panel.prevVersion': 'Previous version',
      'panel.nextVersion': 'Next version',
      'panel.regenerate': 'Regenerate',
      'panel.turns': 'Turn navigation',
      'panel.turn': 'Turn {turn}',
      'panel.turnJump': 'Jump to turn {turn}',
      'panel.reasoning': 'Reasoning',
      'panel.reasoningShow': 'Show reasoning',
      'panel.reasoningHide': 'Hide reasoning',
      'panel.failed': 'The request failed: {message}',
      'panel.context': 'Context',
      'panel.usageHint': 'Context {percent}% · {used} / {window} tokens',
      'panel.thinking': 'Thinking…',
      'panel.usage': 'Usage',
      'panel.usageInput': 'Input (uncached)',
      'panel.usageOutput': 'Output',
      'panel.usageCacheRead': 'Cache hit',
      'panel.usageCacheWrite': 'Cache write',
      'panel.usageReasoning': 'Reasoning (in output)',
      'panel.usageTotal': 'Total tokens',
      'panel.usageCalls': 'Model calls',
      'panel.usageTitleCalls': 'Title calls',
      'panel.usageCost': 'Estimated cost',
      'panel.usageUnpriced': 'No unit price: {model}',
      'panel.usageUnpricedModels': 'Unpriced models',
      'panel.attach': 'Attach files',
      'panel.attachHint': 'Text files only, up to 4 files; drop or paste them here',
      'panel.attachRemove': 'Remove {name}',
      'panel.attachTooBig': '“{name}” is larger than 2 MB and was skipped.',
      'panel.attachTooMany': 'At most 4 files may be attached.',
      'panel.attachEmpty': '“{name}” is empty and was skipped.',
      'panel.attachNotText': '“{name}” is not a text file and was skipped.',
      'panel.attachFailed': '“{name}” could not be read.',
      'panel.attachTruncated': '“{name}” is longer than {limit} characters; only the first {limit} were kept.',
      'panel.attachChars': '{count} characters',
      'panel.attachCut': 'cut',
      'panel.attachReading': 'Reading files…',
      'panel.sendNoModel': 'Add a model under Settings → Models first.',
      'panel.sendEmpty': 'Write a message or attach a file to send.',
      'panel.sendReading': 'Reading the attached files…',
      'panel.draftTokens': '≈ {tokens} tokens',
      'panel.draftTokensHint': 'Estimated tokens in this message, including attached files.',
      'panel.dismiss': 'Dismiss',
      'panel.composerLabel': 'Message',
      'panel.transcript': 'Conversation',
      'panel.you': 'You',
      'panel.assistantName': 'DeepSeek',
      'panel.announce.thinking': 'Answering…',
      'panel.announce.done': 'Answer ready.',
      'panel.announce.stopped': 'Answer stopped.',
      'panel.announce.failed': 'The answer failed.',
      'panel.storageTrimmed': 'Local storage is full: older versions of replies and older conversations are no longer being saved. Delete old conversations to free space.',
      'panel.storageFailed': 'Local storage is full or unavailable: this conversation is not being saved.',
      'panel.longConversation': 'This conversation has {count} messages, close to what one request can carry. Start a new one before it stops working.',
      'panel.search': 'Web search',
      'panel.searchHint': 'The model decides whether to search, and reads pages as needed.',
      'panel.searchStarting': 'Searching the web…',
      'panel.searchRound': 'Web search · round {round} · queries: {count}',
      'panel.searchRead': 'Reading a web page…',
      'panel.searchReading': 'Reading {host}…',
      'panel.searchFound': 'Sources found: {count} · working…',
      'panel.searchReused': '{count} reused',
      'panel.searchReusedOnly': 'Reusing earlier results · {count} reused',
      'panel.searchError': 'Search failed: {message}',
      'panel.searchQueries': 'Queries',
      'panel.searchSummaryRounds': 'Searches: {rounds}',
      'panel.searchSummaryReads': 'Pages read: {count}',
      'panel.sources': 'Sources · {count}',
      'panel.sourcesCited': '{count} cited',
      'panel.cited': 'Cited',
      'panel.searchFailed': 'Web search returned no usable sources; this reply used none.',
      'panel.searchFailedDetail': 'Web search failed: {message}',
      'panel.reasoningRunning': 'Thinking',
      'panel.reasoningDone': 'Thought for {duration}',
      'panel.reasoningSeconds': '{seconds}s',
      'panel.rich': 'Rich reply',
      'panel.richHint': 'Present answers with cards, charts, diagrams or a relevant image. Works together with Web search.',
      'panel.richFailed': 'This reply could not be shown as an interface.',
      'panel.richFailedHint': 'The model did not return a valid layout. Retrying in plain text usually works.',
      'panel.richRetryPlain': 'Retry in plain text',
      'panel.richRaw': 'Show raw output',
      'panel.reasoningMinutes': '{minutes}m {seconds}s',
      'panel.reasoningMinutesOnly': '{minutes}m',
      'panel.jumpBottom': 'Back to the latest reply',
    }

    const zh = {
      'panel.title': '聊天',
      'mode.label': '聊天与 Agent',
      'mode.agent': 'Agent',
      'mode.chat': '聊天',
      'mode.switchToAgent': '切换到 Agent',
      'mode.switchToChat': '切换到聊天',
      'panel.nav': '聊天导航',
      'panel.newChat': '新对话',
      // 按钮和它那两个只有图标的双生按钮，沿用外壳自己的「新建会话」措辞；
      // `panel.newChat` 仍是未命名对话显示的标题。
      'panel.newSession': '新会话',
      'panel.newSessionLabel': '新建会话',
      'panel.history': '对话记录',
      'panel.historyEmpty': '还没有对话',
      'panel.historyPinned': '置顶',
      'panel.historyToday': '今天',
      'panel.historyYesterday': '昨天',
      'panel.historyWeek': '最近 7 天',
      'panel.historyEarlier': '更早',
      'panel.pin': '置顶对话',
      'panel.unpin': '取消置顶',
      'panel.rename': '重命名对话',
      'panel.deleteChat': '删除对话',
      'panel.historySearch': '搜索对话',
      'panel.historySearchClear': '清除搜索',
      'panel.historySearchEmpty': '没有匹配的对话',
      'panel.historySearchCount': '找到 {count} 段对话',
      'panel.collapseSidebar': '收起对话记录',
      'panel.expandSidebar': '展开对话记录',
      'panel.resizeSidebar': '调整对话记录栏宽度',
      'panel.model': '模型',
      'panel.modelLoading': '正在读取模型…',
      'panel.modelEmpty': '还没有配置模型',
      'panel.modelEmptyHint': '请在「设置 → 模型」中添加提供商。',
      'panel.modelError': '读取模型列表失败：{message}',
      'panel.retry': '重试',
      'panel.effort': '思考强度',
      'panel.effortDefault': '默认',
      'panel.effortOff': '关闭',
      'panel.effortMinimal': '极低',
      'panel.effortLow': '低',
      'panel.effortMedium': '中',
      'panel.effortHigh': '高',
      'panel.effortMax': '最高',
      'panel.deepThink': '深度思考',
      'panel.deepThinkHint': '先推理再回答；滑到「关闭」即停用。',
      'panel.emptyTitle': '有什么可以帮你的？',
      'panel.placeholder': '发消息…',
      'panel.placeholderStreaming': '正在回复，可以先写下一条…',
      'panel.send': '发送',
      'panel.stop': '停止',
      'panel.stopping': '正在停止…',
      'panel.stopped': '已停止',
      'panel.leakedToolCall': '模型把工具调用写成了正文，已隐藏；重新发送这个问题即可再试一次。',
      'panel.copy': '复制',
      'panel.copied': '已复制',
      'panel.copyCode': '复制代码',
      'panel.wrapCode': '长行换行',
      'panel.edit': '编辑',
      'panel.editSave': '保存并重发',
      'panel.editCancel': '取消',
      'panel.editHint': '将重新生成此条之后的回复；原来的问题和回复会保留为可切换的版本。',
      'panel.versions': '第 {index} / {total} 个版本',
      'panel.prevVersion': '上一个版本',
      'panel.nextVersion': '下一个版本',
      'panel.regenerate': '重新生成',
      'panel.turns': '轮次导航',
      'panel.turn': '第 {turn} 轮',
      'panel.turnJump': '跳转到第 {turn} 轮',
      'panel.reasoning': '思考过程',
      'panel.reasoningShow': '展开思考过程',
      'panel.reasoningHide': '收起思考过程',
      'panel.failed': '请求失败：{message}',
      'panel.context': '上下文',
      'panel.usageHint': '上下文 {percent}% · {used} / {window} tokens',
      'panel.thinking': '正在思考…',
      'panel.usage': '用量',
      'panel.usageInput': '输入（未缓存）',
      'panel.usageOutput': '输出',
      'panel.usageCacheRead': '缓存命中',
      'panel.usageCacheWrite': '缓存写入',
      'panel.usageReasoning': '思考（含在输出）',
      'panel.usageTotal': '合计 tokens',
      'panel.usageCalls': '模型调用',
      'panel.usageTitleCalls': '标题调用',
      'panel.usageCost': '预估花费',
      'panel.usageUnpriced': '未配置单价：{model}',
      'panel.usageUnpricedModels': '未配置单价的模型',
      'panel.attach': '附加文件',
      'panel.attachHint': '仅支持文本文件，最多 4 个；也可以拖进来或直接粘贴',
      'panel.attachRemove': '移除 {name}',
      'panel.attachTooBig': '「{name}」超过 2 MB，已跳过。',
      'panel.attachTooMany': '最多只能附加 4 个文件。',
      'panel.attachEmpty': '「{name}」是空文件，已跳过。',
      'panel.attachNotText': '「{name}」不是文本文件，已跳过。',
      'panel.attachFailed': '「{name}」读取失败。',
      'panel.attachTruncated': '「{name}」超过 {limit} 个字符，只保留了前 {limit} 个。',
      'panel.attachChars': '{count} 个字符',
      'panel.attachCut': '已截断',
      'panel.attachReading': '正在读取文件…',
      'panel.sendNoModel': '请先在「设置 → 模型」里添加模型。',
      'panel.sendEmpty': '输入内容或附加文件后才能发送。',
      'panel.sendReading': '正在读取附件…',
      'panel.draftTokens': '≈ {tokens} tokens',
      'panel.draftTokensHint': '这条消息（含附件）的预估 token 数。',
      'panel.dismiss': '关闭提示',
      'panel.composerLabel': '消息',
      'panel.transcript': '对话内容',
      'panel.you': '你',
      'panel.assistantName': 'DeepSeek',
      'panel.announce.thinking': '正在回答…',
      'panel.announce.done': '回答已完成。',
      'panel.announce.stopped': '回答已停止。',
      'panel.announce.failed': '回答失败。',
      'panel.storageTrimmed': '本地存储已满：旧版本的回复和较早的对话不再保存。删除旧对话可以腾出空间。',
      'panel.storageFailed': '本地存储已满或不可用：当前对话没有被保存。',
      'panel.longConversation': '这段对话已有 {count} 条消息，接近一次请求能携带的上限；建议新开一段对话。',
      'panel.search': '联网搜索',
      'panel.searchHint': '由模型判断是否联网，并按需打开网页。',
      'panel.searchStarting': '正在联网搜索…',
      'panel.searchRound': '联网检索 · 第 {round} 轮 · {count} 个查询',
      'panel.searchRead': '正在阅读网页…',
      'panel.searchReading': '正在阅读 {host}…',
      'panel.searchFound': '已找到 {count} 个来源，继续整理…',
      'panel.searchReused': '已复用 {count} 个',
      'panel.searchReusedOnly': '复用已有检索结果 · {count} 个查询',
      'panel.searchError': '检索失败：{message}',
      'panel.searchQueries': '检索词',
      'panel.searchSummaryRounds': '检索 {rounds} 轮',
      'panel.searchSummaryReads': '阅读 {count} 页',
      'panel.sources': '来源 · {count}',
      'panel.sourcesCited': '已引用 {count}',
      'panel.cited': '已引用',
      'panel.searchFailed': '联网检索没有拿到可用来源，本次回复未使用检索结果。',
      'panel.searchFailedDetail': '联网检索失败：{message}',
      'panel.reasoningRunning': '深度思考中',
      'panel.reasoningDone': '已深度思考 {duration}',
      'panel.reasoningSeconds': '{seconds} 秒',
      'panel.reasoningMinutes': '{minutes} 分 {seconds} 秒',
      'panel.reasoningMinutesOnly': '{minutes} 分',
      'panel.jumpBottom': '回到最新回复',
      'panel.rich': '富回答',
      'panel.richHint': '用卡片、图表、图示或合适的图片来呈现答案，可以和联网搜索同时开启。',
      'panel.richFailed': '这条回复没能显示成界面。',
      'panel.richFailedHint': '模型没有返回合法的界面结构，用纯文本重试通常就能正常回答。',
      'panel.richRetryPlain': '用纯文本重试',
      'panel.richRaw': '查看原始输出',
    }

    /* ------------------------------------------------------------------ *
     * Store
     * ------------------------------------------------------------------ */

    function emptyData() {
      return { version: 2, activeId: null, conversations: [], selection: undefined, newChat: undefined }
    }

    let sequence = 0
    function newId(prefix) {
      sequence += 1
      return `${prefix}-${Date.now().toString(36)}-${sequence}`
    }

    function text(value, fallback = '') {
      return typeof value === 'string' ? value : fallback
    }

    function cleanSelection(value) {
      if (value === null || typeof value !== 'object') return undefined
      if (typeof value.provider !== 'string' || typeof value.model !== 'string') return undefined
      return {
        provider: value.provider,
        model: value.model,
        ...(typeof value.reasoningEffort === 'string' ? { reasoningEffort: value.reasoningEffort } : {}),
      }
    }

    function cleanAttachments(value) {
      if (!Array.isArray(value)) return undefined
      const attachments = value
        .filter(entry => entry !== null && typeof entry === 'object' && typeof entry.name === 'string')
        .slice(0, MAX_ATTACH_FILES)
        .map(entry => ({
          name: entry.name,
          content: text(entry.content).slice(0, MAX_ATTACH_CHARS),
          ...(entry.truncated === true ? { truncated: true } : {}),
        }))
        .filter(entry => entry.content.length > 0)
      return attachments.length === 0 ? undefined : attachments
    }

    function cleanSources(value) {
      if (!Array.isArray(value)) return undefined
      const sources = value
        .filter(entry => entry !== null && typeof entry === 'object' && typeof entry.url === 'string')
        .slice(0, 300)
        .map(entry => ({
          index: Number.isFinite(entry.index) ? entry.index : 0,
          title: text(entry.title) || entry.url,
          url: entry.url,
          snippet: text(entry.snippet),
          ...(typeof entry.publishedAt === 'string' && entry.publishedAt.length > 0
            ? { publishedAt: entry.publishedAt.slice(0, 40) }
            : {}),
        }))
      return sources.length === 0 ? undefined : sources
    }

    function cleanReads(value) {
      if (!Array.isArray(value)) return undefined
      const reads = value
        .filter(entry => typeof entry === 'string' && /^https?:\/\//iu.test(entry))
        .slice(0, 20)
        .map(entry => entry.slice(0, 2000))
      return reads.length === 0 ? undefined : reads
    }

    function cleanQueries(value) {
      if (!Array.isArray(value)) return undefined
      const queries = value
        .filter(entry => typeof entry === 'string' && entry.trim().length > 0)
        .slice(0, 20)
        .map(entry => entry.trim().slice(0, 200))
      return queries.length === 0 ? undefined : queries
    }

    /**
     * DeepSeek's native tool-call markup (DSML) sometimes leaks into assistant
     * text instead of a structured call. The Host now recovers it while
     * streaming, but a reply saved by an older build can still carry the raw
     * block; this removes complete blocks (and stray tags) from assistant
     * messages only, so a user pasting the syntax still sees their own text.
     */
    const DSML_BARS = '[\\uFF5C|]+'
    const DSML_WRAPPER = '(?:tool_|function_)?calls?'
    const DSML_BLOCK_SOURCE = `<\\s*(?:${DSML_BARS}\\s*)?DSML\\s*(?:${DSML_BARS}\\s*)?${DSML_WRAPPER}\\s*>[\\s\\S]*?<\\s*\\/\\s*(?:${DSML_BARS}\\s*)?DSML\\s*(?:${DSML_BARS}\\s*)?${DSML_WRAPPER}\\s*>`
    const DSML_TAG_SOURCE = `<\\/?\\s*(?:${DSML_BARS}\\s*)?DSML\\s*(?:${DSML_BARS}\\s*)?[^>]*>`

    function stripDsml(value) {
      const source = typeof value === 'string' ? value : ''
      if (source.length === 0) return { text: '', hadBlock: false }
      let hadBlock = false
      // A fenced code block may be explaining the syntax; leave it alone.
      const cleaned = source.split(/(```[\s\S]*?```)/g).map(part => {
        if (part.startsWith('```')) return part
        hadBlock = new RegExp(DSML_BLOCK_SOURCE, 'i').test(part) || hadBlock
        return part
          .replace(new RegExp(DSML_BLOCK_SOURCE, 'gi'), '')
          .replace(new RegExp(DSML_TAG_SOURCE, 'gi'), '')
      }).join('')
      return {
        text: cleaned.replace(/\n{3,}/g, '\n\n').trim(),
        hadBlock,
      }
    }

    /**
     * Restore the versions of an edited question. Each entry is one version of
     * the question: its text, its attachments, and the replies that followed it
     * (`tail`). The version on screen keeps its replies live in
     * `conversation.messages`, so its entry carries no `tail`.
     * @param value - stored `variants` array.
     * @param depth - nesting depth, so a corrupted tree cannot recurse forever.
     * @returns cleaned versions, or undefined when there are none.
     */
    function cleanVariants(value, depth) {
      if (!Array.isArray(value) || depth > 64) return undefined
      const entries = value.length > MAX_STORED_VERSIONS ? value.slice(-MAX_STORED_VERSIONS) : value
      const variants = []
      for (const entry of entries) {
        if (entry === null || typeof entry !== 'object' || typeof entry.text !== 'string') continue
        const attachments = cleanAttachments(entry.attachments)
        const tail = Array.isArray(entry.tail)
          ? entry.tail.slice(0, MAX_STORED_TAIL)
            .map(message => cleanMessage(message, depth + 1))
            .filter(message => message !== undefined)
          : []
        variants.push({
          id: text(entry.id) || newId('version'),
          text: entry.text,
          ...(attachments === undefined ? {} : { attachments }),
          ...(Number.isFinite(entry.createdAt) ? { createdAt: entry.createdAt } : {}),
          ...(tail.length === 0 ? {} : { tail }),
        })
      }
      return variants.length === 0 ? undefined : variants
    }

    /**
     * Restore the stored versions of a reply. Each entry is a full snapshot of
     * one answer (text, reasoning, sources, usage…), not a message: a reply has
     * no thread after it to keep, so switching one only swaps its contents.
     * @param value - stored `variants` array.
     * @param depth - nesting depth, so a corrupted tree cannot recurse forever.
     * @returns cleaned replies, or undefined when there are none.
     */
    function cleanReplyVariants(value, depth) {
      if (!Array.isArray(value) || depth > 64) return undefined
      const entries = value.length > MAX_STORED_VERSIONS ? value.slice(-MAX_STORED_VERSIONS) : value
      const variants = []
      for (const entry of entries) {
        if (entry === null || typeof entry !== 'object' || typeof entry.text !== 'string') continue
        // Reuse the message cleaner for its assistant branch (DSML stripping,
        // source and usage validation), then drop the message-only fields.
        const cleaned = cleanMessage({ ...entry, role: 'assistant', variants: undefined }, depth + 1)
        if (cleaned === undefined) continue
        const { id: _id, role: _role, variants: _variants, variant: _variant, ...fields } = cleaned
        variants.push({ id: text(entry.id) || newId('version'), ...fields })
      }
      return variants.length === 0 ? undefined : variants
    }

    function cleanMessage(value, depth = 0) {
      if (value === null || typeof value !== 'object') return undefined
      if (value.role !== 'user' && value.role !== 'assistant') return undefined
      const isAssistant = value.role === 'assistant'
      const rawText = text(value.text)
      const rawReasoning = text(value.reasoning)
      const cleanedText = isAssistant ? stripDsml(rawText) : { text: rawText, hadBlock: false }
      const cleanedReasoning = isAssistant ? stripDsml(rawReasoning) : { text: rawReasoning, hadBlock: false }
      const leakedToolCall = isAssistant && (value.leakedToolCall === true
        || (cleanedText.text.length === 0
          && (cleanedText.hadBlock || (cleanedReasoning.hadBlock && rawText.trim().length === 0))))
      const attachments = cleanAttachments(value.attachments)
      const sources = cleanSources(value.sources)
      const searchQueries = cleanQueries(value.searchQueries)
      const searchReads = cleanReads(value.searchReads)
      // A user turn stores the versions its question was edited through; a reply
      // stores the versions it was regenerated into.
      const variants = value.role === 'user'
        ? cleanVariants(value.variants, depth)
        : cleanReplyVariants(value.variants, depth)
      let variantIndex
      if (variants !== undefined) {
        const stored = Math.trunc(Number(value.variant))
        const matched = variants.findIndex(entry => entry.text === rawText)
        variantIndex = Number.isFinite(stored)
          ? Math.max(0, Math.min(variants.length - 1, stored))
          : matched === -1 ? variants.length - 1 : matched
      }
      return {
        id: text(value.id) || newId(value.role),
        role: value.role,
        text: cleanedText.text,
        ...(variants === undefined ? {} : { variants, variant: variantIndex }),
        ...(cleanedReasoning.text.length > 0 ? { reasoning: cleanedReasoning.text } : {}),
        ...(Number.isFinite(value.reasoningMs) && value.reasoningMs > 0
          ? { reasoningMs: Math.round(value.reasoningMs) }
          : {}),
        ...(attachments === undefined ? {} : { attachments }),
        ...(sources === undefined ? {} : { sources }),
        ...(searchQueries === undefined ? {} : { searchQueries }),
        ...(searchReads === undefined ? {} : { searchReads }),
        ...(Number.isFinite(value.searchRounds) && value.searchRounds > 0
          ? { searchRounds: Math.trunc(value.searchRounds) }
          : {}),
        ...(value.usage !== null && typeof value.usage === 'object' ? { usage: value.usage } : {}),
        ...(typeof value.provider === 'string' ? { provider: value.provider } : {}),
        ...(typeof value.model === 'string' ? { model: value.model } : {}),
        ...(typeof value.error === 'string' ? { error: value.error } : {}),
        ...(typeof value.searchError === 'string' ? { searchError: value.searchError.slice(0, 300) } : {}),
        ...(value.webSearchFailed === true ? { webSearchFailed: true } : {}),
        ...(value.stopReason === 'aborted' ? { stopReason: 'aborted' } : {}),
        ...(value.webSearch === true ? { webSearch: true } : {}),
        ...(value.format === 'openui' && !leakedToolCall ? { format: 'openui' } : {}),
        ...(value.richLibrary === 'chat' && !leakedToolCall ? { richLibrary: 'chat' } : {}),
        ...(leakedToolCall ? { leakedToolCall: true } : {}),
        createdAt: Number.isFinite(value.createdAt) ? value.createdAt : Date.now(),
      }
    }

    function cleanConversation(value) {
      if (value === null || typeof value !== 'object' || !Array.isArray(value.messages)) return undefined
      const messages = value.messages.map(message => cleanMessage(message)).filter(message => message !== undefined)
      const storedUsage = Array.isArray(value.usageLedger) ? cleanUsageLedger(value.usageLedger) : undefined
      let usageLedger = storedUsage !== undefined && storedUsage.length > 0 ? storedUsage : undefined
      if (usageLedger === undefined) {
        const derived = deriveUsageLedger(messages)
        usageLedger = derived.length > 0 ? derived : (storedUsage ?? [])
      }
      return {
        id: text(value.id) || newId('chat'),
        title: text(value.title),
        createdAt: Number.isFinite(value.createdAt) ? value.createdAt : Date.now(),
        updatedAt: Number.isFinite(value.updatedAt) ? value.updatedAt : Date.now(),
        provider: text(value.provider),
        model: text(value.model),
        draft: text(value.draft),
        webSearch: value.webSearch === true,
        rich: value.rich === true,
        pinned: value.pinned === true,
        ...(typeof value.reasoningEffort === 'string' && value.reasoningEffort.length > 0
          ? { reasoningEffort: value.reasoningEffort }
          : {}),
        titleGenerated: value.titleGenerated === true,
        titleAttempts: Number.isFinite(value.titleAttempts) ? value.titleAttempts : 0,
        usageLedger,
        messages,
      }
    }

    /**
     * Drafts typed but not yet sent. They are kept in their own small entry,
     * so a pause in typing writes a few bytes instead of the whole history.
     */
    const DRAFTS_KEY = 'dsh-chat.drafts.v1'
    const drafts = new Map()
    let draftTimer = undefined

    function loadDrafts() {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(DRAFTS_KEY) ?? 'null')
        if (parsed === null || typeof parsed !== 'object') return
        for (const [id, value] of Object.entries(parsed)) {
          if (typeof value === 'string' && value.length > 0) drafts.set(id, value)
        }
      } catch {
        /* no drafts to restore */
      }
    }

    function flushDrafts() {
      clearTimeout(draftTimer)
      draftTimer = undefined
      try {
        window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(Object.fromEntries(drafts)))
      } catch {
        /* storage denied: the draft stays in memory */
      }
    }

    /** Record what the composer holds for one conversation and persist it shortly. */
    function setDraft(conversation, value) {
      conversation.draft = value
      if (value.length === 0) drafts.delete(conversation.id)
      else drafts.set(conversation.id, value)
      clearTimeout(draftTimer)
      draftTimer = setTimeout(flushDrafts, 400)
    }

    function loadData() {
      try {
        loadDrafts()
        const raw = window.localStorage.getItem(STORAGE_KEY)
        if (raw === null) return emptyData()
        const parsed = JSON.parse(raw)
        if (parsed === null || typeof parsed !== 'object' || !Array.isArray(parsed.conversations)) {
          return emptyData()
        }
        // An untouched new chat has no content and therefore no history entry;
        // older builds saved such empty records, so drop them on load.
        const conversations = parsed.conversations
          .map(cleanConversation)
          .filter(entry => entry !== undefined && entry.messages.length > 0)
        // The one new chat that has not been sent yet. It is not a history
        // entry, but what was typed into it is kept like any other
        // conversation's draft: leaving it and coming back — through the
        // button, the brand lockup or a reload — shows the same input.
        const newChat = cleanConversation(parsed.newChat)
        const keepsNewChat = newChat !== undefined
          && newChat.messages.length === 0
          && !conversations.some(entry => entry.id === newChat.id)
        // Whatever was typed since the last full save wins over the copy in it.
        for (const entry of conversations) {
          const draft = drafts.get(entry.id)
          if (draft !== undefined) entry.draft = draft
        }
        if (keepsNewChat) {
          const draft = drafts.get(newChat.id)
          if (draft !== undefined) newChat.draft = draft
        }
        return {
          version: 2,
          activeId: conversations.some(entry => entry.id === parsed.activeId) ? parsed.activeId : null,
          conversations,
          selection: cleanSelection(parsed.selection),
          ...(keepsNewChat ? { newChat } : {}),
        }
      } catch {
        return emptyData()
      }
    }

    /**
     * Stored left-column geometry. A width the user never dragged stays `null`,
     * which leaves the column on the responsive default instead of freezing
     * today's 280px into the preference.
     * @returns the stored width (or null) and collapse flag.
     */
    function loadLayout() {
      try {
        const raw = window.localStorage.getItem(LAYOUT_KEY)
        if (raw === null) return { width: null, collapsed: false }
        const parsed = JSON.parse(raw)
        if (parsed === null || typeof parsed !== 'object') return { width: null, collapsed: false }
        const width = Number.isFinite(parsed.width) ? contractSidebarWidth(parsed.width) : null
        return { width, collapsed: parsed.collapsed === true }
      } catch {
        return { width: null, collapsed: false }
      }
    }

    function saveLayout(next) {
      try {
        window.localStorage.setItem(LAYOUT_KEY, JSON.stringify({ width: next.width, collapsed: next.collapsed }))
      } catch {
        /* storage denied: the column keeps the in-memory geometry */
      }
    }

    /**
     * Normalise a stored width: whole px inside [SIDEBAR_MIN, SIDEBAR_MAX], whatever
     * an older version or a hand-edited entry left behind.
     * @param px - requested width.
     * @returns the width to store, in px.
     */
    function contractSidebarWidth(px) {
      const value = Number.isFinite(px) ? px : SIDEBAR_DEFAULT
      return Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(value)))
    }

    /**
     * Width the column draws when nothing is stored: a narrower default for a
     * narrower page, measured on the panel rather than the window, so a squeezed
     * Chat column does not keep a desktop-sized default.
     * @param pageWidth - measured panel width.
     * @returns the responsive default width.
     */
    function defaultSidebarWidth(pageWidth) {
      if (!(pageWidth > 0)) return SIDEBAR_DEFAULT
      if (pageWidth < 720) return 220
      if (pageWidth < 900) return 240
      if (pageWidth < 1080) return 264
      return SIDEBAR_DEFAULT
    }

    /**
     * Widest the column may be drawn on this page: the contract ceiling, lowered
     * by the room the conversation keeps for itself.
     * @param pageWidth - measured panel width (0 before the first measurement).
     * @returns the ceiling in px.
     */
    function sidebarCeiling(pageWidth) {
      return pageWidth > 0 ? Math.min(SIDEBAR_MAX, pageWidth - SIDEBAR_MAIN_MIN) : SIDEBAR_MAX
    }

    /**
     * Resolve the width actually drawn, and therefore the width a gesture may set.
     * This is the same expression the column's CSS applies (max-width then
     * min-width), so a width read from the edge, a width announced to assistive
     * technology and a width written to storage are always the same number.
     * @param preference - stored width, or null while the user never chose one.
     * @param pageWidth - measured panel width (0 before the first measurement).
     * @returns the drawn width in px.
     */
    function resolveSidebarWidth(preference, pageWidth) {
      const wanted = preference ?? defaultSidebarWidth(pageWidth)
      const drawn = Math.max(SIDEBAR_MIN, Math.min(sidebarCeiling(pageWidth), Math.round(wanted)))
      return Math.round(drawn)
    }

    let saveTimer = undefined

    /** Old reply versions are the first thing to go when storage is full. */
    const dropVariants = (key, value) => (key === 'variants' ? undefined : value)

    /** Then the older half of the history, always keeping the open conversation. */
    const dropOldConversations = activeId => (key, value) => {
      if (key !== 'conversations' || !Array.isArray(value)) return value
      const keep = Math.max(1, Math.ceil(value.length / 2))
      return value.filter((entry, index) => index < keep || entry.id === activeId)
    }

    /**
     * Write the whole store. When storage is full the copy is trimmed (old
     * versions, then older conversations) instead of losing the newest turns in
     * silence; what happened is returned so the page can say so.
     * @param data - the store's data.
     * @param trimmed - whether a full copy has already been found not to fit.
     * @returns null, or the key of the line that explains the loss.
     */
    function persist(data, trimmed) {
      const write = replacer => {
        try {
          window.localStorage.setItem(
            STORAGE_KEY,
            replacer === undefined ? JSON.stringify(data) : JSON.stringify(data, replacer),
          )
          return true
        } catch {
          return false
        }
      }
      if (trimmed) return write(dropVariants) ? 'panel.storageTrimmed' : 'panel.storageFailed'
      if (write()) return null
      if (write(dropVariants) || write(dropOldConversations(data.activeId))) return 'panel.storageTrimmed'
      return 'panel.storageFailed'
    }

    let storeData
    const store = {
      // Read on first use: starting the app does not parse and clean the whole
      // stored history until something actually needs it.
      get data() {
        if (storeData === undefined) storeData = loadData()
        return storeData
      },
      set data(value) { storeData = value },
      subscribers: new Set(),
      /** Key of the line the composer shows while a save is losing data. */
      warning: null,
      /** A full copy no longer fits; writes are trimmed until something is deleted. */
      trimmed: false,
      pending: false,
      emit() {
        for (const subscriber of this.subscribers) subscriber()
      },
      subscribe(subscriber) {
        this.subscribers.add(subscriber)
        return () => { this.subscribers.delete(subscriber) }
      },
      saveSoon() {
        this.pending = true
        clearTimeout(saveTimer)
        saveTimer = setTimeout(() => { this.flush() }, 250)
      },
      /** Write now, if anything is waiting to be written. */
      flush() {
        clearTimeout(saveTimer)
        saveTimer = undefined
        if (!this.pending) return
        this.pending = false
        const result = persist(this.data, this.trimmed)
        if (result === 'panel.storageTrimmed') this.trimmed = true
        if (result === this.warning) return
        this.warning = result
        this.emit()
      },
    }

    function useStore() {
      const [, bump] = useState(0)
      useEffect(() => store.subscribe(() => bump(value => value + 1)), [])
      return store.data
    }

    /** In-flight completions, one per conversation. */
    const liveRuns = new Map()

    function activeConversation(data) {
      return data.conversations.find(entry => entry.id === data.activeId)
    }

    /**
     * Build a brand-new chat seeded with the defaults a new conversation starts
     * from (deep thinking on at a level, web search on). It stays out of the
     * stored conversation list until the first message is sent, so an untouched
     * New chat never leaves a blank entry in the history.
     * @param selection - provider and model for the new chat.
     * @param defaults - `webSearch`, `rich` and the starting `reasoningEffort`.
     * @returns a conversation not yet attached to the store.
     */
    function createConversation(selection, defaults = {}) {
      return {
        id: newId('chat'),
        title: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        provider: selection?.provider ?? '',
        model: selection?.model ?? '',
        webSearch: defaults.webSearch === true,
        rich: defaults.rich === true,
        ...(defaults.reasoningEffort === undefined ? {} : { reasoningEffort: defaults.reasoningEffort }),
        usageLedger: [],
        messages: [],
      }
    }

    /**
     * The one new chat that has not been sent yet. It is remembered in the
     * store but never in the conversations list, so it stays out of the history
     * while what was typed into it survives leaving and returning to it — by
     * either route into a new chat, and a reload.
     * @param selection - provider and model for a new chat.
     * @param defaults - `webSearch`, `rich` and the starting `reasoningEffort`.
     * @returns the remembered new chat, or a fresh one now remembered.
     */
    function openNewChatDraft(selection, defaults) {
      const remembered = store.data.newChat
      if (remembered !== undefined && remembered !== null) return remembered
      const created = createConversation(selection, defaults)
      store.data.newChat = created
      return created
    }

    /* ------------------------------------------------------------------ *
     * Host calls
     * ------------------------------------------------------------------ */

    /** One animation frame, or a timer where the page has no requestAnimationFrame. */
    function requestFrame(callback) {
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        return { kind: 'frame', id: window.requestAnimationFrame(callback) }
      }
      return { kind: 'timer', id: setTimeout(callback, 0) }
    }

    function cancelFrame(handle) {
      if (handle === null) return
      if (handle.kind === 'frame') window.cancelAnimationFrame?.(handle.id)
      else clearTimeout(handle.id)
    }

    /** Whether Chat itself collapsed the Agent column, so leaving Chat may restore it. */
    const sidebarHandoff = { collapsedByChat: false }

    /**
     * Chat's own left column, while the Chat panel is mounted. The exit stage
     * collapses it first — the same slide the Agent column makes on entry — so
     * both directions open with a column closing. ChatPage installs `collapse`
     * (a transient, non-persisting slide to zero width that resolves when the
     * track has settled) and `restore` while mounted.
     */
    const chatColumnStage = { collapse: null, restore: null, toggle: null, newChat: null }

    /**
     * Whether Chat and Agent share the frame's own sidebar button and New
     * Session button. The frame's button calls `layout.toggleSidebar()`; while
     * Chat is the active panel this plugin routes that call to Chat's own
     * column, so one button drives whichever column is on screen. Set once at
     * apply time, when the layout service accepted that routing; when it did
     * not, Chat keeps its own controls below.
     */
    const sharedControls = { enabled: false }

    /** The frame's own `toggleSidebar`, before this plugin routed it. */
    const hostToggleSidebar = new WeakMap()

    /**
     * Call the frame's real sidebar toggle. Chat's own hand-off and the exit
     * stage must reach the Agent column even while the routed method would
     * send the call to Chat's column instead.
     * @param layout - the client layout service.
     */
    function toggleHostSidebar(layout) {
      const original = hostToggleSidebar.get(layout)
      if (original !== undefined) {
        original.call(layout)
        return
      }
      layout.toggleSidebar()
    }

    /** Whether the reader asked the system to reduce motion. */
    function prefersReducedMotion() {
      return typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    }

    /**
     * Duration of the host's own slow track transition, in ms: the same curve
     * the frame uses when its Agent column collapses, so Chat's column closes
     * on the same clock. Zero when the reader asked for reduced motion.
     * @returns duration in ms.
     */
    function hostTrackMotionMs() {
      try {
        if (prefersReducedMotion()) return 0
        const root = typeof document !== 'undefined' ? document.body : null
        if (root === null) return 300
        const raw = getComputedStyle(root).getPropertyValue('--ds-transition-duration-slow').trim()
        const value = parseFloat(raw)
        if (!Number.isFinite(value)) return 300
        return raw.endsWith('ms') ? value : value * 1000
      } catch {
        return 300
      }
    }

    /** Wait for a CSS transition on `element` for `property`, with a fallback. */
    function waitForTransition(element, property, timeout) {
      return new Promise(resolve => {
        let done = false
        let timer = null
        const finish = () => {
          if (done) return
          done = true
          if (timer !== null) clearTimeout(timer)
          element.removeEventListener('transitionend', onEnd)
          resolve()
        }
        const onEnd = event => {
          if (event.target !== element) return
          if (property !== undefined && event.propertyName !== property) return
          finish()
        }
        element.addEventListener('transitionend', onEnd)
        timer = setTimeout(finish, timeout)
      })
    }

    /** The frame's published sidebar state; the layout service has no getter. */
    function agentSidebarIsCollapsed() {
      return typeof document !== 'undefined'
        && typeof document.querySelector === 'function'
        && document.querySelector('[data-sidebar-collapsed]') !== null
    }

    /**
     * Collapse the Agent's navigation column if it is expanded.
     *
     * `ctx.layout` exposes only `toggleSidebar()`, so the frame's own
     * `data-sidebar-collapsed` marker is the published state this reads; without
     * it an "already collapsed" sidebar would be toggled back open. The write
     * itself stays on the layout service.
     * @param layout - the client layout service.
     * @returns whether this call collapsed the sidebar.
     */
    function collapseAgentSidebar(layout) {
      if (agentSidebarIsCollapsed()) return false
      try {
        toggleHostSidebar(layout)
        return true
      } catch {
        /* the layout may be mid-teardown */
        return false
      }
    }

    /**
     * Expand the Agent column again when leaving Chat, but only when Chat was
     * the one that collapsed it. A column the user expanded in the meantime —
     * or one that was already a rail before Chat — is left untouched.
     * @param layout - the client layout service.
     */
    function restoreAgentSidebar(layout) {
      if (!sidebarHandoff.collapsedByChat) return
      if (!agentSidebarIsCollapsed()) {
        sidebarHandoff.collapsedByChat = false
        return
      }
      try {
        toggleHostSidebar(layout)
        sidebarHandoff.collapsedByChat = false
      } catch {
        /* leave the flag set so a later transition can try again */
      }
    }

    /**
     * Hand the Agent column over to Chat on entry and restore it on exit.
     * `panelInfo` notifies on every layout change, so only an actual panel
     * transition schedules work, and the frame is given one animation frame to
     * commit the switch (and any narrow auto-close) first.
     * @param layout - the client layout service.
     * @returns a disposer for the subscription and any pending frame.
     */
    function watchChatPanel(layout, isStageBusy = () => false) {
      if (layout === undefined || layout === null || typeof layout.panelInfo?.subscribe !== 'function') return undefined
      let previous = null
      let pending = false
      let frame = null
      const settle = () => {
        pending = false
        frame = null
        // The staged hand-off owns both the sidebar and the panel switch while
        // it runs; the watcher must not collapse or restore underneath it.
        if (isStageBusy()) return
        const active = layout.panelInfo.getSnapshot()?.activePanelId ?? null
        if (active === PANEL_KEY) {
          if (collapseAgentSidebar(layout)) sidebarHandoff.collapsedByChat = true
          return
        }
        restoreAgentSidebar(layout)
      }
      const check = () => {
        const next = layout.panelInfo.getSnapshot()?.activePanelId ?? null
        if (next === previous) return
        previous = next
        if (pending) return
        pending = true
        frame = requestFrame(settle)
      }
      const unsubscribe = layout.panelInfo.subscribe(check)
      // The Chat panel may already be active when this plugin activates.
      check()
      return () => {
        if (typeof unsubscribe === 'function') unsubscribe()
        pending = false
        cancelFrame(frame)
        frame = null
        // An unload while Chat is open must not strand the Agent column closed.
        try {
          restoreAgentSidebar(layout)
        } catch {
          /* the layout may already be gone */
        }
      }
    }

    function apiUrl(path) {
      try {
        return new URL(path, document.baseURI).toString()
      } catch {
        return `/${path}`
      }
    }

    async function streamCompletion(payload, onEvent, signal) {
      const response = await fetch(apiUrl(STREAM_URL), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify(payload),
        signal,
      })
      if (!response.ok) {
        let detail = `${response.status} ${response.statusText}`
        try {
          const body = await response.json()
          if (typeof body?.error === 'string') detail = body.error
        } catch { /* keep the status text */ }
        throw new Error(detail)
      }
      if (response.body === null) throw new Error('The Host returned no response stream')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let sawTerminal = false

      const consume = block => {
        const payloadText = block
          .split('\n')
          .filter(line => line.startsWith('data:'))
          .map(line => line.slice(5).trim())
          .join('')
        if (payloadText.length === 0) return
        let event
        try {
          event = JSON.parse(payloadText)
        } catch {
          return // a malformed frame is not an answer; ignore just that frame
        }
        if (event?.type === 'done' || event?.type === 'error') sawTerminal = true
        onEvent(event)
      }

      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let boundary = buffer.indexOf('\n\n')
        while (boundary !== -1) {
          consume(buffer.slice(0, boundary))
          buffer = buffer.slice(boundary + 2)
          boundary = buffer.indexOf('\n\n')
        }
      }
      buffer += decoder.decode()
      if (buffer.trim().length > 0) consume(buffer)
      if (!sawTerminal) throw new Error('The reply ended before the model finished')
    }

    async function fetchModelDetails(provider, model, signal) {
      const response = await fetch(apiUrl(`${CATALOG_URL}?provider=${encodeURIComponent(provider)}&model=${encodeURIComponent(model)}`), {
        method: 'GET',
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
        signal,
      })
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)
      return await response.json()
    }

    /**
     * Load the Agent's shared model catalog. Set by `apply` from the plugin
     * context, so the panel does not depend on slot-injected props.
     * @returns the Host's `RemoteResult<ModelCatalog>`.
     */
    let loadModelCatalog = async () => { throw new Error('The model catalog channel is unavailable') }

    /* ------------------------------------------------------------------ *
     * Formatting
     * ------------------------------------------------------------------ */

    function estimateTokens(value) {
      if (typeof value !== 'string' || value.length === 0) return 0
      let tokens = 0
      for (const character of value) {
        const code = character.codePointAt(0)
        const wide = (code >= 0x2e80 && code <= 0x9fff)
          || (code >= 0xac00 && code <= 0xd7af)
          || (code >= 0xf900 && code <= 0xfaff)
          || (code >= 0xff00 && code <= 0xffef)
        tokens += wide ? 1 : 0.28
      }
      return Math.ceil(tokens)
    }

    function formatTokens(value) {
      if (!Number.isFinite(value)) return '—'
      if (value >= 1000) {
        const scaled = value / 1000
        return `${scaled >= 100 ? Math.round(scaled) : scaled.toFixed(1).replace(/\.0$/, '')}K`
      }
      return String(Math.max(0, Math.round(value)))
    }

    function formatBytes(value) {
      if (!Number.isFinite(value) || value <= 0) return '0 B'
      if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`
      if (value >= 1024) return `${(value / 1024).toFixed(1)} KB`
      return `${Math.round(value)} B`
    }

    /** A plain integer for call counts. */
    function formatCount(value) {
      if (!Number.isFinite(value)) return '—'
      return String(Math.max(0, Math.round(value)))
    }

    /**
     * Keep the finite, non-negative token counters of one provider report.
     * DSH's counters are disjoint: `inputTokens` is uncached input, cache reads
     * and writes are reported separately, and `reasoningTokens` is already part
     * of `outputTokens`. That contract is what the price table must be applied
     * to, not a prompt total that already folds cache hits in.
     * @param value - raw usage object.
     * @returns the cleaned counters, or undefined when nothing was reported.
     */
    function cleanUsage(value) {
      if (value === null || typeof value !== 'object') return undefined
      const usage = {}
      for (const field of USAGE_FIELDS) {
        const number = Number(value[field])
        if (Number.isFinite(number) && number >= 0) usage[field] = number
      }
      if (usage.inputTokens === undefined
        && usage.outputTokens === undefined
        && usage.cacheReadTokens === undefined
        && usage.cacheWriteTokens === undefined) return undefined
      if (usage.inputTokens === undefined) usage.inputTokens = 0
      if (usage.outputTokens === undefined) usage.outputTokens = 0
      return usage
    }

    /**
     * Split one usage report into the counters the panel sums and prices.
     * Reasoning is informational here: it is already inside `outputTokens`.
     * @param usage - raw or cleaned usage.
     * @returns disjoint counts and their total.
     */
    function usageParts(usage) {
      const count = field => {
        const number = Number(usage?.[field])
        return Number.isFinite(number) && number > 0 ? number : 0
      }
      const input = count('inputTokens')
      const cacheRead = count('cacheReadTokens')
      const cacheWrite = count('cacheWriteTokens')
      const output = count('outputTokens')
      return {
        input,
        output,
        cacheRead,
        cacheWrite,
        reasoning: count('reasoningTokens'),
        total: input + cacheRead + cacheWrite + output,
      }
    }

    /**
     * Consumption records of a conversation. The stored ledger is authoritative;
     * conversations saved before the ledger existed derive one from every answer
     * generation still in their history, including replies kept as old versions
     * and replies stored behind another question version.
     * @param conversation - conversation to read.
     * @returns ledger records in generation order.
     */
    function usageRecords(conversation) {
      const ledger = Array.isArray(conversation.usageLedger) ? conversation.usageLedger : undefined
      if (ledger !== undefined && ledger.length > 0) return ledger
      const derived = deriveUsageLedger(conversation.messages)
      return derived.length > 0 ? derived : (ledger ?? [])
    }

    /**
     * Rebuild the consumption ledger of a conversation that predates it. Only
     * the active version of each question or reply is live; the other versions
     * live in `variants` and are counted here, while the active snapshot is
     * skipped so the same generation is never counted twice.
     * @param messages - cleaned conversation messages.
     * @returns one record per reply generation that reported usage.
     */
    function deriveUsageLedger(messages) {
      const records = []
      const push = (source, usage) => {
        const cleaned = cleanUsage(usage)
        if (cleaned === undefined) return
        records.push({
          id: newId('bill'),
          kind: 'reply',
          provider: typeof source.provider === 'string' ? source.provider : '',
          model: typeof source.model === 'string' ? source.model : '',
          ...(Number.isFinite(source.createdAt) ? { at: source.createdAt } : {}),
          usage: cleaned,
        })
      }
      const visit = list => {
        for (const message of list) {
          if (message === null || typeof message !== 'object') continue
          if (message.role === 'assistant') {
            const variants = Array.isArray(message.variants) ? message.variants : []
            const active = versionIndexOf(message)
            const liveUsage = cleanUsage(message.usage)
            if (liveUsage !== undefined) push(message, liveUsage)
            else if (variants[active] !== undefined) push(variants[active], variants[active].usage)
            variants.forEach((variant, index) => {
              if (variant === null || typeof variant !== 'object' || index === active) return
              push(variant, variant.usage)
            })
          } else if (message.role === 'user') {
            const variants = Array.isArray(message.variants) ? message.variants : []
            const active = versionIndexOf(message)
            variants.forEach((variant, index) => {
              if (variant === null || typeof variant !== 'object' || index === active) return
              if (Array.isArray(variant.tail)) visit(variant.tail)
            })
          }
        }
      }
      visit(messages)
      return records
    }

    /**
     * Normalize a stored consumption ledger.
     * @param value - stored `usageLedger` array.
     * @returns cleaned records, or undefined when the value is not an array.
     */
    function cleanUsageLedger(value) {
      if (!Array.isArray(value)) return undefined
      const records = []
      for (const entry of value.slice(-MAX_STORED_USAGE)) {
        if (entry === null || typeof entry !== 'object') continue
        const usage = cleanUsage(entry.usage)
        if (usage === undefined) continue
        records.push({
          id: text(entry.id) || newId('bill'),
          kind: entry.kind === 'title' ? 'title' : 'reply',
          provider: typeof entry.provider === 'string' ? entry.provider : '',
          model: typeof entry.model === 'string' ? entry.model : '',
          ...(Number.isFinite(entry.calls) && entry.calls >= 0 ? { calls: Math.trunc(entry.calls) } : {}),
          ...(Number.isFinite(entry.at) ? { at: entry.at } : {}),
          usage,
        })
      }
      return records
    }

    /**
     * Append or replace one consumption record. Repeated usage events for the
     * same generation share an id, so a cumulative update replaces the earlier
     * partial report instead of adding to it.
     * @param conversation - conversation whose ledger is updated.
     * @param id - stable id for this generation (or title request).
     * @param entry - kind, provider, model, call count, time, and raw usage.
     * @returns whether a record was written.
     */
    function recordUsage(conversation, id, entry) {
      const usage = cleanUsage(entry.usage)
      if (usage === undefined) return false
      if (!Array.isArray(conversation.usageLedger)) conversation.usageLedger = []
      const record = {
        id,
        kind: entry.kind === 'title' ? 'title' : 'reply',
        provider: typeof entry.provider === 'string' ? entry.provider : '',
        model: typeof entry.model === 'string' ? entry.model : '',
        ...(Number.isFinite(entry.calls) && entry.calls >= 0 ? { calls: Math.trunc(entry.calls) } : {}),
        at: Number.isFinite(entry.at) ? entry.at : Date.now(),
        usage,
      }
      const index = conversation.usageLedger.findIndex(item => item.id === id)
      if (index === -1) conversation.usageLedger.push(record)
      else conversation.usageLedger[index] = record
      if (conversation.usageLedger.length > MAX_STORED_USAGE) {
        conversation.usageLedger.splice(0, conversation.usageLedger.length - MAX_STORED_USAGE)
      }
      usageRevision += 1
      return true
    }

    function conversationTokens(conversation) {
      let measured
      for (const message of conversation.messages) {
        if (message.usage !== undefined && message.role === 'assistant') {
          // A tool-using reply reports the last request's conversation size
          // separately from the summed tokens spent across its model calls.
          measured = Number.isFinite(message.usage.contextTokens)
            ? message.usage.contextTokens
            : usageParts(message.usage).total
        }
      }
      if (measured !== undefined) return { tokens: measured, measured: true }
      // Nothing measured yet: estimate from the text. The caller adds the draft.
      let estimated = 0
      for (const message of conversation.messages) {
        estimated += estimateTokens(message.text) + estimateTokens(message.reasoning) + 4
        for (const attachment of message.attachments ?? []) estimated += estimateTokens(attachment.content)
      }
      return { tokens: estimated, measured: false }
    }

    /**
     * Sum the provider-reported usage of one conversation's lifetime, including
     * every web-search step, title request and old reply version that reported
     * usage. The active branch's context size is tracked separately.
     * @param conversation - conversation to summarize.
     * @returns token totals, cache hit rate, record counts, and known call count.
     */
    function usageTotals(conversation) {
      const totals = {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        reasoning: 0,
        total: 0,
        requests: 0,
        replies: 0,
        titles: 0,
        calls: 0,
        callsKnown: true,
        hitRate: 0,
      }
      for (const record of usageRecords(conversation)) {
        const parts = usageParts(record.usage)
        totals.input += parts.input
        totals.output += parts.output
        totals.cacheRead += parts.cacheRead
        totals.cacheWrite += parts.cacheWrite
        totals.reasoning += parts.reasoning
        totals.total += parts.total
        totals.requests += 1
        if (record.kind === 'title') totals.titles += 1
        else totals.replies += 1
        const calls = Number(record.calls)
        if (Number.isFinite(calls) && calls >= 0) totals.calls += Math.trunc(calls)
        else totals.callsKnown = false
      }
      // DSH reports the three input buckets disjointly, so the prompt is their sum.
      const promptTokens = totals.input + totals.cacheRead + totals.cacheWrite
      totals.hitRate = promptTokens > 0 ? Math.min(1, totals.cacheRead / promptTokens) : 0
      return totals
    }

    /**
     * Resolve one route's unit prices. Input and output are required; a cache
     * price left out falls back to the uncached input price, which is how a
     * provider that bills cache writes as ordinary input is represented.
     * @param provider - provider route id.
     * @param model - model id.
     * @param pricing - `{ currency, prices }` from the Host.
     * @returns per-million prices, or undefined when this route is unpriced.
     */
    function priceFor(provider, model, pricing) {
      const table = pricing?.prices ?? {}
      const entry = table[`${provider}/${model}`] ?? table[model]
      if (entry === null || typeof entry !== 'object') return undefined
      const input = Number(entry.input)
      const output = Number(entry.output)
      if (!Number.isFinite(input) || input < 0 || !Number.isFinite(output) || output < 0) return undefined
      const cacheRead = entry.cacheRead === undefined ? input : Number(entry.cacheRead)
      const cacheWrite = entry.cacheWrite === undefined ? input : Number(entry.cacheWrite)
      if (!Number.isFinite(cacheRead) || cacheRead < 0) return undefined
      if (!Number.isFinite(cacheWrite) || cacheWrite < 0) return undefined
      return { input, output, cacheRead, cacheWrite }
    }

    /**
     * Price one usage report from the configured per-million-token table.
     * @param usage - raw usage report.
     * @param provider - provider route id.
     * @param model - model id.
     * @param pricing - `{ currency, prices }` from the Host.
     * @returns the cost in the configured currency, or undefined when unpriced.
     */
    function costOfUsage(usage, provider, model, pricing) {
      const price = priceFor(provider, model, pricing)
      if (price === undefined) return undefined
      const parts = usageParts(usage)
      return (parts.input * price.input
        + parts.cacheRead * price.cacheRead
        + parts.cacheWrite * price.cacheWrite
        + parts.output * price.output) / 1_000_000
    }

    /**
     * Sum the estimated cost across a conversation's lifetime consumption.
     * @param conversation - conversation to price.
     * @param pricing - `{ currency, prices }` from the Host.
     * @returns cost plus priced/unpriced call counts and the unpriced routes.
     */
    function conversationCost(conversation, pricing) {
      let cost = 0
      let priced = 0
      let unpriced = 0
      const missing = new Map()
      for (const record of usageRecords(conversation)) {
        const provider = typeof record.provider === 'string' && record.provider.length > 0
          ? record.provider
          : (conversation.provider ?? '')
        const model = typeof record.model === 'string' && record.model.length > 0
          ? record.model
          : (conversation.model ?? '')
        const value = costOfUsage(record.usage, provider, model, pricing)
        const calls = Number.isFinite(record.calls) ? Math.max(1, Math.trunc(record.calls)) : 1
        if (value === undefined) {
          unpriced += calls
          const key = `${provider}/${model}`
          const entry = missing.get(key) ?? { provider, model, calls: 0, tokens: 0 }
          entry.calls += calls
          entry.tokens += usageParts(record.usage).total
          missing.set(key, entry)
          continue
        }
        cost += value
        priced += calls
      }
      return { cost, priced, unpriced, unpricedModels: [...missing.values()] }
    }

    /** Whole-percent cache hit rate. */
    function formatPercent(value) {
      if (!Number.isFinite(value)) return '—'
      return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`
    }

    /** Currency amount with a precision that suits tiny numbers. */
    function formatCost(value, currency) {
      if (!Number.isFinite(value) || value <= 0) return `${currency}0`
      if (value < 0.01) return `${currency}${value.toFixed(4)}`
      if (value < 1) return `${currency}${value.toFixed(3)}`
      return `${currency}${value.toFixed(2)}`
    }

    /**
     * Provisional title used before the model names the conversation: the first
     * user message with leading filler and trailing punctuation trimmed.
     * @param value - the first user message text.
     * @returns a short, topic-like line.
     */
    function summaryOf(value) {
      const line = text(value).replace(/\s+/g, ' ').trim()
      if (line.length === 0) return ''
      const stripped = line
        .replace(/^(?:请|帮我|帮忙|麻烦|你能|能否|可以)\s*/u, '')
        .replace(/[。？！?!.]+$/u, '')
        .trim()
      const source = stripped.length > 0 ? stripped : line
      return source.length > 28 ? `${source.slice(0, 28)}…` : source
    }

    function titleOf(conversation, fallback) {
      if (typeof conversation.title === 'string' && conversation.title.length > 0) return conversation.title
      const first = conversation.messages.find(message => message.role === 'user')
      if (first === undefined) return fallback
      return summaryOf(first.text) || fallback
    }

    /**
     * Drop the adapter's `<signature>` preamble from reasoning. Some providers
     * stream a private signature block first; it is replay metadata, not text a
     * reader should see. Mirrors the Agent transcript's display preparation.
     * @param value - raw reasoning.
     * @returns display-ready reasoning.
     */
    function reasoningText(value) {
      const raw = typeof value === 'string' ? value : ''
      if (raw[0] !== '<') return raw
      const opening = '<signature>'
      if (opening.startsWith(raw)) return ''
      if (!raw.startsWith(opening)) return raw
      const closing = '</signature>'
      const end = raw.indexOf(closing, opening.length)
      if (end === -1) return ''
      let start = end + closing.length
      while (start < raw.length) {
        if (raw[start] === '\n') start += 1
        else if (raw[start] === '\r' && raw[start + 1] === '\n') start += 2
        else break
      }
      return raw.slice(start)
    }

    function firstLine(value) {
      const newline = value.indexOf('\n')
      return newline === -1 ? value : value.slice(0, newline)
    }

    /**
     * One-line preview for a folded reasoning block. While the model is still
     * thinking, prefer the last completed paragraph so the preview advances at
     * paragraph boundaries instead of flickering on every token.
     * @param value - display-ready reasoning text.
     * @param running - whether reasoning is still streaming.
     * @returns a clipped single-line summary.
     */
    function reasoningSummary(value, running) {
      const body = value.replace(/\r\n?/g, '\n')
      if (body.trim().length === 0) return ''
      let summary = ''
      if (running) {
        // The collapsed preview only needs the newest paragraphs; scanning the
        // tail keeps this linear no matter how long the reasoning chain grows.
        let tail = body.length > 4000 ? body.slice(-4000) : body
        if (body.length > 4000) {
          const firstNewline = tail.indexOf('\n')
          if (firstNewline !== -1) tail = tail.slice(firstNewline + 1)
        }
        let paragraphStart = 0
        const separator = /\n(?:[ \t]*\n)+/g
        let match
        while ((match = separator.exec(tail)) !== null) {
          const line = firstLine(tail.slice(paragraphStart, match.index)).trim()
          if (line.length > 0) summary = line
          paragraphStart = match.index + match[0].length
        }
        if (summary.length === 0) summary = firstLine(tail.slice(paragraphStart)).trim()
      } else {
        summary = firstLine(body).trim()
      }
      const plain = summary
        .replace(/^#{1,6}\s+/u, '')
        .replace(/^>\s?/u, '')
        .replace(/^[-*+]\s+/u, '')
        .replaceAll('**', '')
        .replace(/`/g, '')
        .replace(/\s+/g, ' ')
        .trim()
      return clipText(plain, 96)
    }

    function clipText(value, limit) {
      const content = String(value)
      if (content.length <= limit) return content
      return `${content.slice(0, Math.max(0, limit - 1))}…`
    }

    /**
     * Human duration for a settled reasoning block.
     * @param value - measured thinking time in milliseconds.
     * @param t - translator from the panel props.
     * @returns the localized duration, or an empty string when unknown.
     */
    function reasoningDuration(value, t) {
      if (!Number.isFinite(value) || value <= 0) return ''
      const seconds = Math.max(1, Math.round(value / 1000))
      if (seconds < 60) return t('panel.reasoningSeconds', { seconds })
      const minutes = Math.floor(seconds / 60)
      const rest = seconds % 60
      return rest === 0
        ? t('panel.reasoningMinutesOnly', { minutes })
        : t('panel.reasoningMinutes', { minutes, seconds: rest })
    }

    function hostOfUrl(value) {
      try {
        return new URL(value).hostname.replace(/^www\./iu, '')
      } catch {
        return ''
      }
    }

    function publishedLabel(value) {
      if (typeof value !== 'string' || value.length === 0) return ''
      const iso = /^(\d{4}-\d{2}-\d{2})/.exec(value)
      return iso === null ? clipText(value.trim(), 24) : iso[1]
    }

    /**
     * Citation numbers the answer actually used.
     * @param body - assistant answer text.
     * @param sources - the reply's source list.
     * @returns the set of source numbers cited as `[n]` or `【n】`.
     */
    function citedIndexes(body, sources) {
      const cited = new Set()
      if (typeof body !== 'string' || body.length === 0 || sources.length === 0) return cited
      // A number inside code is not a citation the rendered answer links.
      const prose = body
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`[^`\n]*`/g, ' ')
      const pattern = /【(\d{1,3})】|\[(\d{1,3})\]/g
      let match
      while ((match = pattern.exec(prose)) !== null) {
        const number = Number(match[1] ?? match[2])
        const source = sources.find(entry => entry.index === number) ?? sources[number - 1]
        if (source !== undefined) cited.add(source.index || number)
      }
      return cited
    }

    /* ------------------------------------------------------------------ *
     * Markdown
     * ------------------------------------------------------------------ */

    const FENCE = /^(\s{0,3})(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/
    const HEADING = /^(\s{0,3})(#{1,6})\s+(.*)$/
    const RULE = /^\s{0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/
    const QUOTE = /^\s{0,3}>\s?(.*)$/
    const TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/
    /** One list item: indent, bullet or number, and its text. A bare marker is an empty item. */
    const LIST_ITEM = /^(\s*)(?:([-*+])|(\d{1,9})[.)])(?:\s+(.*))?$/
    /** A task-list item opens with `[ ]` or `[x]`. */
    const TASK_ITEM = /^\[([ xX])\](?:\s+(.*))?$/
    /** Display math: a line that opens with `$$`; it closes on a line that ends with `$$`. */
    const MATH_FENCE = /^\s{0,3}\$\$(.*)$/

    /**
     * Sources available to the block being rendered. Rendering is synchronous and
     * single-threaded, so the inline pass can read this without threading a
     * parameter through every recursive helper.
     */
    let citationSources = undefined

    function renderMarkdown(value, translate = fallbackTranslate, sources = undefined) {
      const previous = citationSources
      citationSources = sources
      try {
        return renderSegments(value, translate, sources)
      } finally {
        citationSources = previous
      }
    }

    /**
     * Parsed blocks are cached per stable segment of a reply. While an answer
     * streams, everything before the last blank line is unchanged, so only the
     * growing tail is parsed again; a finished answer is parsed once. The cache
     * is per source list (citations are baked into the parsed blocks) and is
     * dropped when the copy labels change, which is how a locale switch shows.
     */
    const SEGMENT_CACHE_LIMIT = 400
    let segmentCaches = new WeakMap()
    let sharedSegments = new Map()
    let segmentLabels = ''

    function segmentCache(sources) {
      if (!Array.isArray(sources)) return sharedSegments
      let cache = segmentCaches.get(sources)
      if (cache === undefined || cache.size !== sources.length) {
        cache = { size: sources.length, map: new Map() }
        segmentCaches.set(sources, cache)
      }
      return cache.map
    }

    function cachedSegment(text, translate, cache) {
      const hit = cache.get(text)
      if (hit !== undefined) return hit
      const blocks = renderBlocks(text, translate)
      if (cache.size >= SEGMENT_CACHE_LIMIT) {
        const oldest = cache.keys().next()
        if (!oldest.done) cache.delete(oldest.value)
      }
      cache.set(text, blocks)
      return blocks
    }

    /**
     * Cut a reply into segments at the blank lines that end a block. A segment
     * is stable when no code or math fence is still open at its end; the last
     * one is normally the part still being written.
     * @param value - Markdown source.
     * @returns `{ text, stable }` segments in document order.
     */
    function splitSegments(value) {
      const lines = value.replace(/\r\n?/g, '\n').split('\n')
      const segments = []
      let start = 0
      let fence = null
      let math = false
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index]
        if (fence !== null) {
          const closing = FENCE.exec(line)
          if (closing !== null && closing[2][0] === fence[0] && closing[2].length >= fence.length) fence = null
          continue
        }
        if (math) {
          if (line.trim().endsWith('$$')) math = false
          continue
        }
        const opening = FENCE.exec(line)
        if (opening !== null) { fence = opening[2]; continue }
        const mathOpening = MATH_FENCE.exec(line)
        if (mathOpening !== null) {
          if (!mathOpening[1].trim().endsWith('$$')) math = true
          continue
        }
        if (line.trim().length !== 0) continue
        // A loose list continues across its blank lines, so a blank line before
        // another list item does not end the segment.
        let look = index + 1
        while (look < lines.length && lines[look].trim().length === 0) look += 1
        if (look < lines.length && LIST_ITEM.test(lines[look])) continue
        const text = lines.slice(start, index).join('\n')
        if (text.trim().length > 0) segments.push({ text, stable: true })
        start = index + 1
      }
      const tail = lines.slice(start).join('\n')
      if (tail.trim().length > 0) segments.push({ text: tail, stable: fence === null && !math })
      return segments
    }

    function renderSegments(value, translate, sources) {
      if (typeof value !== 'string' || value.trim().length === 0) return null
      const labels = `${translate('panel.copyCode')}\u0000${translate('panel.copied')}\u0000${translate('panel.wrapCode')}`
      if (labels !== segmentLabels) {
        segmentLabels = labels
        segmentCaches = new WeakMap()
        sharedSegments = new Map()
      }
      const segments = splitSegments(value)
      if (segments.length === 0) return null
      // A reply that is one unfinished segment (a long code block still being
      // written) is parsed as a whole, without the per-segment wrapper.
      if (segments.length === 1 && !segments[0].stable) return renderBlocks(value, translate)
      const cache = segmentCache(sources)
      const nodes = []
      for (let index = 0; index < segments.length; index += 1) {
        const segment = segments[index]
        const blocks = segment.stable
          ? cachedSegment(segment.text, translate, cache)
          : renderBlocks(segment.text, translate)
        if (blocks === null) continue
        // Block keys are positional inside one parse, so each segment is scoped
        // in its own fragment.
        nodes.push(h(React.Fragment, { key: `s${index}` }, blocks))
      }
      return nodes.length === 0 ? null : nodes
    }

    function renderBlocks(value, translate) {
      if (typeof value !== 'string' || value.trim().length === 0) return null
      const lines = value.replace(/\r\n?/g, '\n').split('\n')
      const blocks = []
      let index = 0
      let key = 0

      while (index < lines.length) {
        const line = lines[index]
        if (line.trim().length === 0) { index += 1; continue }

        const fence = FENCE.exec(line)
        if (fence !== null) {
          const marker = fence[2][0].repeat(fence[2].length)
          const language = fence[3] ?? ''
          const body = []
          index += 1
          while (index < lines.length) {
            const closing = FENCE.exec(lines[index])
            if (closing !== null && closing[2][0] === marker[0] && closing[2].length >= fence[2].length) {
              index += 1
              break
            }
            body.push(lines[index])
            index += 1
          }
          blocks.push(h(CodeBlock, {
            key: `b${key++}`,
            language,
            code: body.join('\n'),
            copyLabel: translate('panel.copyCode'),
            copiedLabel: translate('panel.copied'),
            wrapLabel: translate('panel.wrapCode'),
          }))
          continue
        }

        const math = MATH_FENCE.exec(line)
        if (math !== null) {
          const body = []
          const inline = math[1].trim()
          index += 1
          if (inline.endsWith('$$')) {
            body.push(inline.slice(0, -2))
          } else {
            body.push(inline)
            while (index < lines.length) {
              const next = lines[index]
              index += 1
              const closing = next.trim()
              if (closing.endsWith('$$')) { body.push(closing.slice(0, -2)); break }
              body.push(next)
            }
          }
          blocks.push(h(MathBlock, { key: `b${key++}`, tex: body.join('\n').trim(), display: true }))
          continue
        }

        const heading = HEADING.exec(line)
        if (heading !== null) {
          blocks.push(h(`h${heading[2].length}`, { key: `b${key++}`, className: 'dsh-chat-md-heading' },
            renderInline(heading[3], `h${key}`)))
          index += 1
          continue
        }

        if (RULE.test(line)) {
          blocks.push(h('hr', { key: `b${key++}`, className: 'dsh-chat-md-rule' }))
          index += 1
          continue
        }

        if (QUOTE.test(line)) {
          const collected = []
          while (index < lines.length) {
            const match = QUOTE.exec(lines[index])
            if (match === null) break
            collected.push(match[1])
            index += 1
          }
          blocks.push(h('blockquote', { key: `b${key++}`, className: 'dsh-chat-md-quote' },
            renderBlocks(collected.join('\n'), translate)))
          continue
        }

        if (LIST_ITEM.test(line)) {
          const list = collectList(lines, index)
          index = list.next
          blocks.push(renderList(list, `b${key++}`))
          continue
        }

        if (line.includes('|') && index + 1 < lines.length && TABLE_SEPARATOR.test(lines[index + 1])) {
          const header = splitRow(line)
          const aligns = splitRow(lines[index + 1]).map(cell => {
            const left = cell.startsWith(':')
            const right = cell.endsWith(':')
            return left && right ? 'center' : right ? 'right' : left ? 'left' : undefined
          })
          const rows = []
          index += 2
          while (index < lines.length && lines[index].includes('|') && lines[index].trim().length > 0) {
            rows.push(splitRow(lines[index]))
            index += 1
          }
          blocks.push(renderTable(header, rows, `b${key++}`, aligns))
          continue
        }

        const paragraph = [line]
        index += 1
        while (index < lines.length) {
          const candidate = lines[index]
          if (candidate.trim().length === 0) break
          if (FENCE.test(candidate) || HEADING.test(candidate) || RULE.test(candidate)
            || QUOTE.test(candidate) || LIST_ITEM.test(candidate) || MATH_FENCE.test(candidate)) break
          if (candidate.includes('|') && index + 1 < lines.length && TABLE_SEPARATOR.test(lines[index + 1])) break
          paragraph.push(candidate)
          index += 1
        }
        blocks.push(h('p', { key: `b${key++}`, className: 'dsh-chat-md-p' },
          renderInline(paragraph.join('\n'), `p${key}`)))
      }

      return blocks.length === 0 ? null : blocks
    }

    function splitRow(line) {
      return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
    }

    /**
     * Parse the list that starts at `start`: the items at this level, their
     * lazy continuation lines, and any nested list (items indented two spaces
     * or more, of either kind). The level's kind follows its first item.
     * @param lines - all lines of the block.
     * @param start - index of the first item.
     * @returns `{ ordered, items, next }`; `next` is the first line after the list.
     */
    function collectList(lines, start) {
      const first = LIST_ITEM.exec(lines[start])
      const baseIndent = first[1].length
      const ordered = first[3] !== undefined
      const items = []
      let index = start
      while (index < lines.length) {
        const line = lines[index]
        if (line.trim().length === 0) {
          // A loose list keeps going across its blank lines; anything else ends it.
          let look = index + 1
          while (look < lines.length && lines[look].trim().length === 0) look += 1
          const next = look < lines.length ? LIST_ITEM.exec(lines[look]) : null
          if (next === null || next[1].length < baseIndent - 1) break
          index = look
          continue
        }
        const match = LIST_ITEM.exec(line)
        if (match === null) break
        const indent = match[1].length
        // Less indented: a list further out. A different kind of marker: a new list.
        if (indent < baseIndent - 1 || indent >= baseIndent + 2) break
        if ((match[3] !== undefined) !== ordered) break
        const item = {
          text: match[4] === undefined ? '' : match[4],
          children: null,
          start: ordered ? Number(match[3]) : undefined,
        }
        index += 1
        while (index < lines.length) {
          const continuation = lines[index]
          if (continuation.trim().length === 0) break
          const nested = LIST_ITEM.exec(continuation)
          if (nested !== null) {
            if (nested[1].length < baseIndent + 2) break
            item.children = collectList(lines, index)
            index = item.children.next
            continue
          }
          if (FENCE.test(continuation) || HEADING.test(continuation) || MATH_FENCE.test(continuation)) break
          if (/^\s{2,}\S/.test(continuation)) {
            item.text += `\n${continuation.trim()}`
            index += 1
            continue
          }
          break
        }
        items.push(item)
      }
      return { ordered, items, next: index }
    }

    function renderList(list, key) {
      const items = list.items.map((item, position) => {
        const itemKey = `${key}-${position}`
        const nested = item.children === null ? null : renderList(item.children, `${itemKey}-n`)
        const task = TASK_ITEM.exec(item.text)
        const body = task === null ? item.text : (task[2] ?? '')
        const checked = task !== null && task[1] !== ' '
        return h('li', {
          key: itemKey,
          className: task === null ? 'dsh-chat-md-li' : 'dsh-chat-md-li dsh-chat-md-task',
          'data-task': task === null ? undefined : checked ? 'done' : 'open',
        },
        task === null
          ? null
          : h('span', {
            className: 'dsh-chat-md-checkbox',
            role: 'checkbox',
            'aria-checked': checked,
            'aria-disabled': true,
          }),
        renderInline(body, itemKey),
        nested)
      })
      const first = list.items[0]?.start
      return list.ordered
        ? h('ol', {
          key,
          className: 'dsh-chat-md-list',
          start: first !== undefined && first !== 1 ? first : undefined,
        }, items)
        : h('ul', { key, className: 'dsh-chat-md-list' }, items)
    }

    function renderTable(header, rows, key, aligns = []) {
      const alignOf = position => (aligns[position] === undefined ? undefined : { textAlign: aligns[position] })
      return h('div', { key, className: 'dsh-chat-md-tablewrap' },
        h('table', { className: 'dsh-chat-md-table' },
          h('thead', null, h('tr', null, header.map((cell, position) => h('th', {
            key: `th${position}`,
            style: alignOf(position),
          }, renderInline(cell, `${key}th${position}`))))),
          h('tbody', null, rows.map((row, rowIndex) => h('tr', { key: `tr${rowIndex}` },
            header.map((_, cellIndex) => h('td', {
              key: `td${cellIndex}`,
              style: alignOf(cellIndex),
            }, renderInline(row[cellIndex] ?? '', `${key}${rowIndex}${cellIndex}`))))))))
    }

    /**
     * Inline Markdown source, compiled once. Each call re-seats `lastIndex`
     * after every token, so the recursive emphasis and link calls cannot
     * disturb the loop they were called from.
     *
     * Order matters: code, image, link, emphasis, inline math, then a bare URL
     * (a URL inside a link or a formula is already consumed by an earlier
     * alternative). `_` only emphasises between non-word characters, so
     * `snake_case_names` stay literal.
     */
    const INLINE_SOURCE = '(`[^`\\n]+`|!\\[[^\\]\\n]*\\]\\([^)\\s]+\\)|\\[[^\\]\\n]*\\]\\([^)\\s]+\\)|\\*\\*[^*\\n]+\\*\\*|__[^_\\n]+__|\\*[^*\\n]+\\*|(?<![\\w])_[^_\\n]+_(?![\\w])|~~[^~\\n]+~~|\\$(?!\\s)[^$\\n]+?(?<!\\s)\\$(?!\\d)|https?:\\/\\/[^\\s<>`"\\[\\]]+)'
    const INLINE_PATTERN = new RegExp(INLINE_SOURCE, 'g')

    /** Drop the punctuation a bare URL picks up from the sentence around it. */
    function trimUrlTail(url) {
      let end = url.length
      let opens = 0
      let closes = 0
      for (let index = 0; index < url.length; index += 1) {
        if (url[index] === '(') opens += 1
        else if (url[index] === ')') closes += 1
      }
      while (end > 0) {
        const char = url[end - 1]
        if ('.,;:!?\'"、。，；：！？'.includes(char)) { end -= 1; continue }
        if (char === ')' && closes > opens) { closes -= 1; end -= 1; continue }
        break
      }
      return url.slice(0, end)
    }

    function renderInline(value, keyPrefix) {
      if (typeof value !== 'string' || value.length === 0) return null
      INLINE_PATTERN.lastIndex = 0
      const nodes = []
      let cursor = 0
      let match
      let index = 0
      while ((match = INLINE_PATTERN.exec(value)) !== null) {
        if (match.index > cursor) nodes.push(value.slice(cursor, match.index))
        const token = match[0]
        if (token.length === 0) break
        const key = `${keyPrefix}-i${index++}`
        const end = match.index + token.length
        if (token.startsWith('`')) {
          nodes.push(h('code', { key, className: 'dsh-chat-md-code' }, token.slice(1, -1)))
        } else if (token.startsWith('![')) {
          const close = token.indexOf('](')
          nodes.push(h(MarkdownImage, { key, src: token.slice(close + 2, -1), alt: token.slice(2, close) }))
        } else if (token.startsWith('[')) {
          const close = token.indexOf('](')
          const label = token.slice(1, close)
          const href = token.slice(close + 2, -1)
          nodes.push(/^(https?:|mailto:)/i.test(href)
            ? h('a', {
              key,
              className: 'dsh-chat-md-link',
              href,
              target: '_blank',
              rel: 'noreferrer noopener',
            }, renderInline(label || href, key))
            : h('span', { key }, renderInline(label, key)))
        } else if (token.startsWith('**') || token.startsWith('__')) {
          nodes.push(h('strong', { key }, renderInline(token.slice(2, -2), key)))
        } else if (token.startsWith('~~')) {
          nodes.push(h('del', { key }, renderInline(token.slice(2, -2), key)))
        } else if (token.startsWith('*') || token.startsWith('_')) {
          nodes.push(h('em', { key }, renderInline(token.slice(1, -1), key)))
        } else if (token.startsWith('$')) {
          nodes.push(h(MathBlock, { key, tex: token.slice(1, -1), display: false }))
        } else {
          const url = trimUrlTail(token)
          nodes.push(h('a', {
            key,
            className: 'dsh-chat-md-link',
            href: url,
            target: '_blank',
            rel: 'noreferrer noopener',
          }, url))
          if (url.length < token.length) nodes.push(token.slice(url.length))
        }
        INLINE_PATTERN.lastIndex = end
        cursor = end
      }
      INLINE_PATTERN.lastIndex = 0
      if (cursor < value.length) nodes.push(value.slice(cursor))
      return expandCitations(nodes)
    }

    /**
     * Turn `【n】` and `[n]` markers into links to the matching search source.
     * Only plain text nodes are touched, so a marker inside inline code or a real
     * Markdown link stays literal.
     * @param nodes - inline render output.
     * @returns the nodes with citation markers linked.
     */
    function expandCitations(nodes) {
      const sources = citationSources
      if (!Array.isArray(sources) || sources.length === 0) return nodes
      const pattern = /【(\d{1,3})】|\[(\d{1,3})\]/g
      const output = []
      for (const node of nodes) {
        if (typeof node !== 'string' || node.length === 0) {
          output.push(node)
          continue
        }
        let cursor = 0
        let match
        pattern.lastIndex = 0
        while ((match = pattern.exec(node)) !== null) {
          const number = Number(match[1] ?? match[2])
          if (cursor < match.index) output.push(node.slice(cursor, match.index))
          const source = sources.find(entry => entry.index === number) ?? sources[number - 1]
          if (source === undefined || typeof source.url !== 'string') {
            output.push(match[0])
          } else {
            output.push(h(CitationLink, {
              key: `cite-${output.length}`,
              source,
              label: match[0],
            }))
          }
          cursor = match.index + match[0].length
        }
        if (cursor < node.length) output.push(node.slice(cursor))
      }
      return output
    }

    /**
     * One `【n】` marker. The link itself goes to the source; hovering or
     * focusing it shows what the source is without leaving the answer.
     */
    function CitationLink({ source, label }) {
      const [anchor, setAnchor] = useState(null)
      const ref = useRef(null)
      const show = () => {
        const element = ref.current
        const page = element === null ? null : element.closest('.dsh-chat-page')
        if (element === null || page === null) return
        // The card is drawn inside the page box (a query container that clips
        // its overflow), so it is placed against that box, not the viewport.
        const rect = element.getBoundingClientRect()
        const box = page.getBoundingClientRect()
        const half = Math.min(172, box.width / 2)
        const below = rect.top - box.top < 190
        setAnchor({
          page,
          x: Math.max(half, Math.min(box.width - half, rect.left + rect.width / 2 - box.left)),
          y: below ? rect.bottom + 8 - box.top : rect.top - 8 - box.top,
          below,
        })
      }
      const hide = () => setAnchor(null)
      const host = hostOfUrl(source.url)
      const published = publishedLabel(source.publishedAt)
      const snippet = typeof source.snippet === 'string' ? source.snippet.trim() : ''
      const card = anchor === null
        ? null
        : h('span', {
          className: 'dsh-chat-cite-card',
          role: 'tooltip',
          'data-below': anchor.below ? '' : undefined,
          style: { left: `${anchor.x}px`, top: `${anchor.y}px` },
        },
        h('span', { className: 'dsh-chat-cite-card-title' }, source.title ?? source.url),
        h('span', { className: 'dsh-chat-cite-card-meta' },
          [host, published].filter(part => part.length > 0).join(' · ')),
        snippet.length === 0
          ? null
          : h('span', { className: 'dsh-chat-cite-card-snippet' }, clipText(snippet, 180)))
      return h('a', {
        ref,
        className: 'dsh-chat-cite-link',
        href: source.url,
        target: '_blank',
        rel: 'noreferrer noopener',
        onMouseEnter: show,
        onMouseLeave: hide,
        onFocus: show,
        onBlur: hide,
      }, label, anchor === null ? null : createPortal(card, anchor.page))
    }

    /** `ReactDOM.createPortal`, or null where the Host exposes no React DOM. */
    let portal = null
    function createPortal(node, container) {
      if (portal === null) {
        try { portal = require('react-dom').createPortal } catch { portal = false }
      }
      return portal === false ? null : portal(node, container)
    }

    /** An image the model linked to. Only http(s) sources are drawn. */
    function MarkdownImage({ src, alt }) {
      const [failed, setFailed] = useState(false)
      if (!/^https?:\/\//i.test(src) || failed) {
        return h('span', { className: 'dsh-chat-md-image-fallback' }, alt.length > 0 ? alt : src)
      }
      return h('img', {
        className: 'dsh-chat-md-image',
        src,
        alt,
        loading: 'lazy',
        referrerPolicy: 'no-referrer',
        onError: () => setFailed(true),
      })
    }

    /**
     * One formula, drawn by KaTeX from the vendored renderer. The stylesheet
     * (with its fonts) is injected the first time a formula is on screen.
     */
    let katexCssInjected = false
    function ensureKatexCss() {
      if (katexCssInjected || typeof document === 'undefined' || document.head === null) return
      katexCssInjected = true
      const style = document.createElement('style')
      style.setAttribute('data-dsh-chat-katex', '')
      style.textContent = KATEX_CSS
      document.head.appendChild(style)
    }

    /**
     * The OpenUI stylesheet is large and static: it is injected the first time
     * the Chat page mounts (before paint) and then left alone for the life of
     * the page, instead of being rendered with every Chat render or loaded by
     * every start of the app.
     */
    let openUiCssInjected = false
    function ensureOpenUiCss() {
      if (openUiCssInjected || typeof document === 'undefined' || document.head === null) return
      openUiCssInjected = true
      const style = document.createElement('style')
      style.setAttribute('data-dsh-chat-openui', '')
      style.textContent = OPENUI_CSS
      document.head.appendChild(style)
    }

    /** The mode switch's stylesheet, injected once however many layers draw it. */
    let modeCssInjected = false
    function ensureModeCss() {
      if (modeCssInjected || typeof document === 'undefined' || document.head === null) return
      modeCssInjected = true
      const style = document.createElement('style')
      style.setAttribute('data-dsh-chat-mode', '')
      style.textContent = MODE_CSS
      document.head.appendChild(style)
    }

    function MathBlock({ tex, display }) {
      const html = useMemo(() => {
        const katex = openui().katex
        if (katex === undefined || tex.trim().length === 0) return null
        try {
          return katex.renderToString(tex, {
            displayMode: display,
            throwOnError: false,
            strict: false,
            output: 'html',
          })
        } catch {
          return null
        }
      }, [tex, display])
      // Before paint, so the first frame is already typeset.
      useLayoutEffect(() => {
        if (html !== null) ensureKatexCss()
      }, [html])
      if (html === null) return h('code', { className: 'dsh-chat-md-code' }, tex)
      return h(display ? 'div' : 'span', {
        className: display ? 'dsh-chat-md-math-block' : 'dsh-chat-md-math',
        dangerouslySetInnerHTML: { __html: html },
      })
    }

    /** Syntax-highlighted code, or null when the language is unknown. */
    function highlightCode(code, language) {
      const hljs = openui().hljs
      if (hljs === undefined || code.length === 0 || code.length > 200_000) return null
      const name = (language ?? '').trim().toLowerCase()
      if (name.length === 0 || !hljs.getLanguage(name)) return null
      try {
        return hljs.highlight(code, { language: name, ignoreIllegals: true }).value
      } catch {
        return null
      }
    }

    function CodeBlock(props) {
      const [copied, setCopied] = useState(false)
      const [wrap, setWrap] = useState(false)
      const copy = useCallback(() => {
        void copyText(props.code).then(ok => {
          if (!ok) return
          setCopied(true)
          setTimeout(() => setCopied(false), 1200)
        })
      }, [props.code])
      const html = useMemo(() => highlightCode(props.code, props.language), [props.code, props.language])
      const language = props.language || 'text'
      return h('div', { className: 'dsh-chat-code', 'data-wrap': wrap ? '' : undefined },
        h('div', { className: 'dsh-chat-code-head' },
          h('span', { className: 'dsh-chat-code-lang' }, language),
          h('div', { className: 'dsh-chat-code-tools' },
            h('button', {
              type: 'button',
              className: 'dsh-chat-code-wrap',
              'aria-pressed': wrap,
              'aria-label': props.wrapLabel,
              title: props.wrapLabel,
              onClick: () => setWrap(value => !value),
            }, h(WrapGlyph)),
            h('button', {
              type: 'button',
              className: 'dsh-chat-code-copy',
              'aria-label': copied ? props.copiedLabel : props.copyLabel,
              title: copied ? props.copiedLabel : props.copyLabel,
              onClick: copy,
            }, copied ? h(CheckGlyph) : h(CopyGlyph)))),
        h('pre', { className: 'dsh-chat-code-pre' },
          html === null
            ? h('code', null, props.code)
            : h('code', { className: `hljs language-${language}`, dangerouslySetInnerHTML: { __html: html } })))
    }

    function fallbackTranslate(key, params) {
      let value = en[key] ?? key
      if (params === undefined) return value
      return value.replace(/\{(\w+)\}/g, (whole, name) => (
        Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : whole
      ))
    }

    async function copyText(value) {
      try {
        if (window.navigator.clipboard === undefined) return false
        await window.navigator.clipboard.writeText(value)
        return true
      } catch {
        return false
      }
    }

    /* ------------------------------------------------------------------ *
     * Components
     * ------------------------------------------------------------------ */

    function makeT(props) {
      return (key, params) => {
        let value
        if (typeof props.t === 'function') {
          try { value = props.t(key, params) } catch { value = undefined }
        }
        if (typeof value !== 'string' || value === key) return fallbackTranslate(key, params)
        return value
      }
    }

    /** Sidebar rail glyph for the Chat panel row. */
    function ChatRailIcon(props) {
      const size = Number.isFinite(props.size) ? props.size : 18
      return h('svg', {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        'aria-hidden': true,
        focusable: 'false',
        className: 'dsh-chat-rail-glyph',
      }, h('path', {
        d: 'M4.6 4.2h14.8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6.5L8.1 20a.75.75 0 0 1-1.2-.6v-2.2H4.6a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.7,
        'stroke-linejoin': 'round',
      }), h('circle', { cx: 8.2, cy: 10.7, r: 1.1, fill: 'currentColor' }),
      h('circle', { cx: 12, cy: 10.7, r: 1.1, fill: 'currentColor' }),
      h('circle', { cx: 15.8, cy: 10.7, r: 1.1, fill: 'currentColor' }))
    }

    /**
     * The official DeepSeek whale, the same silhouette the DSH shell draws in
     * its brand row and favicon. `currentColor` lets the mark ride the ink of
     * the surface it sits on in either theme; callers that want brand emphasis
     * set the color themselves.
     */
    function DeepSeekMark(props) {
      const size = Number.isFinite(props.size) ? props.size : 24
      return h('svg', {
        viewBox: '0 0 50 50',
        width: size,
        height: size,
        'aria-hidden': true,
        focusable: 'false',
        className: props.className === undefined
          ? 'dsh-chat-whale'
          : `dsh-chat-whale ${props.className}`,
      }, h('path', {
        d: WHALE_PATH,
        fill: 'currentColor',
        'fill-rule': 'nonzero',
      }))
    }

    /**
     * The official "deepseek" wordmark, the same letterforms the DSH shell
     * draws in its sidebar brand row. `currentColor` lets it ride the ink of
     * the surface it sits on in either theme.
     */
    function BrandWordmark(props) {
      const height = Number.isFinite(props.size) ? props.size : WORDMARK_VIEWBOX.height
      return h('svg', {
        viewBox: `${WORDMARK_VIEWBOX.x} 0 ${WORDMARK_VIEWBOX.width} ${WORDMARK_VIEWBOX.height}`,
        width: (height * WORDMARK_VIEWBOX.width) / WORDMARK_VIEWBOX.height,
        height,
        'aria-hidden': true,
        focusable: 'false',
        className: 'dsh-chat-wordmark',
      }, WORDMARK_PATHS.map((d, index) => h('path', { key: index, d, fill: 'currentColor' })))
    }

    /**
     * Panel-edge glyph for both left-column toggles: a frame with its leading
     * column marked, so "collapse" and "show" read as one control.
     */
    function SidebarGlyph(props) {
      const size = Number.isFinite(props.size) ? props.size : 16
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        'aria-hidden': true,
        focusable: 'false',
        className: 'dsh-chat-glyph',
      },
      h('rect', {
        x: 1.7, y: 2.7, width: 12.6, height: 10.6, rx: 2.4,
        fill: 'none', stroke: 'currentColor', 'stroke-width': 1.35,
      }),
      h('path', {
        d: 'M6.3 3.1v9.8',
        fill: 'none', stroke: 'currentColor', 'stroke-width': 1.35, 'stroke-linecap': 'round',
      }))
    }

    /**
     * Top-level Agent / Chat switch. The same control renders in the Agent
     * sidebar (through `sidebar.session.action`) and at the top of Chat's own
     * left column, so switching modes reads as one navigation surface rather
     * than two unrelated pages.
     */
    function ModeTabs(props) {
      const { t, active } = props
      const items = [
        { id: 'agent', label: t('mode.agent') },
        { id: 'chat', label: t('mode.chat') },
      ]
      const select = id => {
        if (id === active) return
        if (typeof props.onSelect === 'function') props.onSelect(id)
      }
      // Two buttons that switch the whole application mode, not tabs of one
      // panel: a pressed state says that, where `tab` would promise a tabpanel
      // that does not exist.
      return h('div', {
        className: 'dsh-chat-modes',
        role: 'group',
        'aria-label': t('mode.label'),
      }, items.map((item, index) => {
        const selected = item.id === active
        // With no selected mode (a utility panel is open), the first tab is
        // still reachable with Tab; roving focus follows the selection.
        const focusable = selected || (active !== 'agent' && active !== 'chat' && index === 0)
        return h('button', {
          key: item.id,
          type: 'button',
          tabIndex: focusable ? 0 : -1,
          'aria-pressed': selected ? 'true' : 'false',
          'data-active': selected ? '' : undefined,
          className: 'dsh-chat-mode',
          onClick: () => { select(item.id) },
          onKeyDown: event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            const step = event.key === 'ArrowRight' ? 1 : -1
            select(items[(index + step + items.length) % items.length].id)
          },
        }, item.label)
      }))
    }

    /**
     * Layer around the New-session row: adds the Agent / Chat switch above the
     * host's New-session content. In the collapsed rail the same destination is
     * one icon, stacked under New session by the shell.
     */
    function ChatModeLayer(props) {
      const { wide, children, t, usePanelInfo, openChat, openAgent } = props
      useLayoutEffect(() => { ensureModeCss() }, [])
      const active = usePanelInfo(info => (
        info.activePanelId === PANEL_KEY ? 'chat' : info.activePanelId === null ? 'agent' : ''
      ))
      // The frame's New Session button is this layer's forwarded content. While
      // Chat is the active panel the same button starts a new chat instead of
      // an Agent session: the capture handler runs before the host's own click
      // handler and stops it. Chat is mounted whenever it is active, so its
      // `newChat` is available; without it the click is left to the host.
      const onNewSessionCapture = event => {
        if (active !== 'chat' || chatColumnStage.newChat === null) return
        event.preventDefault()
        event.stopPropagation()
        chatColumnStage.newChat()
      }
      if (!wide) {
        const chatActive = active === 'chat'
        return h(React.Fragment, null,
          h('div', { className: 'dsh-chat-newsession-hook', onClickCapture: onNewSessionCapture }, children),
          h('button', {
            type: 'button',
            className: 'dsh-chat-rail-mode',
            'data-active': chatActive ? '' : undefined,
            'aria-pressed': chatActive ? 'true' : 'false',
            'aria-label': chatActive ? t('mode.switchToAgent') : t('mode.switchToChat'),
            title: chatActive ? t('mode.switchToAgent') : t('mode.switchToChat'),
            onClick: () => { (chatActive ? openAgent : openChat)() },
          }, h(ChatRailIcon, { size: 18 })))
      }
      return h(React.Fragment, null,
        h('div', { className: 'dsh-chat-mode-stack' },
          h(ModeTabs, {
            t,
            active,
            onSelect: id => { (id === 'chat' ? openChat : openAgent)() },
          }),
          h('div', { className: 'dsh-chat-mode-row', onClickCapture: onNewSessionCapture }, children)))
    }

    /** Report one client-side fact to the Host so it survives the browser console. */
    function reportDiag(kind, detail) {
      try {
        void fetch(apiUrl('api/dsh-chat.diag'), {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ kind, detail: String(detail ?? '').slice(0, 8000), at: new Date().toISOString() }),
        }).catch(() => {})
      } catch { /* diagnostics must never cascade */ }
    }

    /**
     * Keeps a render failure from blanking the panel: the user sees what broke and
     * the message reaches the Host log.
     */
    class ChatErrorBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }

      static getDerivedStateFromError(error) {
        return { error }
      }

      componentDidCatch(error, info) {
        const detail = [
          error && error.stack ? error.stack : String(error),
          info && info.componentStack ? info.componentStack : '',
        ].filter(part => typeof part === 'string' && part.length > 0).join('\n')
        console.error('[dsh-chat] panel crashed:', error)
        reportDiag('crash', detail)
      }

      render() {
        if (this.state.error !== null) {
          return h('div', { className: 'dsh-chat-crash' },
            h('h2', { className: 'dsh-chat-crash-title' }, this.props.title ?? 'Chat'),
            h('p', { className: 'dsh-chat-crash-text' }, String(this.state.error?.message ?? this.state.error)))
        }
        return this.props.children
      }
    }

    /**
     * Themed dropdown. A native `<select>` popup is drawn by the OS and cannot be
     * styled, so this renders its own listbox with keyboard support.
     */
    function Picker(props) {
      const { ariaLabel, value, groups, onSelect, className } = props
      const [open, setOpen] = useState(false)
      const [active, setActive] = useState(-1)
      const rootRef = useRef(null)
      const triggerRef = useRef(null)

      const flat = useMemo(() => {
        const items = []
        for (const group of groups) for (const item of group.items) items.push(item)
        return items
      }, [groups])

      const current = flat.find(item => item.key === value)
      const currentGroup = groups.find(group => group.items.some(item => item.key === value))
      const currentLabel = current?.label ?? '—'
      // The trigger keeps focus while the listbox is open, so it owns the
      // active-descendant pointer for assistive tech.
      const baseId = typeof React.useId === 'function' ? React.useId() : 'dsh-chat-picker'
      const optionId = index => `${baseId}-option-${index}`

      useEffect(() => {
        if (!open) return undefined
        const index = flat.findIndex(item => item.key === value)
        setActive(index >= 0 ? index : 0)
        const onPointerDown = event => {
          if (rootRef.current !== null && rootRef.current.contains(event.target)) return
          setOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        return () => document.removeEventListener('pointerdown', onPointerDown, true)
      }, [open])

      // Keyboard navigation must keep the highlighted option in view.
      useEffect(() => {
        if (!open || active < 0 || typeof document === 'undefined') return
        document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' })
      }, [open, active])

      const choose = item => {
        setOpen(false)
        setActive(-1)
        triggerRef.current?.focus()
        onSelect(item.key)
      }

      const onKeyDown = event => {
        if (event.key === 'Escape' && open) {
          event.preventDefault()
          event.stopPropagation()
          setOpen(false)
          return
        }
        if (event.key === 'Home' || event.key === 'End') {
          if (!open) return
          event.preventDefault()
          setActive(event.key === 'Home' ? 0 : flat.length - 1)
          return
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          if (!open) { setOpen(true); return }
          setActive(index => {
            const base = index < 0 ? (event.key === 'ArrowDown' ? -1 : flat.length) : index
            const next = event.key === 'ArrowDown' ? base + 1 : base - 1
            return Math.max(0, Math.min(flat.length - 1, next))
          })
          return
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          if (!open) { setOpen(true); return }
          const item = flat[active]
          if (item !== undefined) choose(item)
        }
      }

      let cursor = -1
      return h('div', {
        className: className === undefined ? 'dsh-chat-picker' : `dsh-chat-picker ${className}`,
        ref: rootRef,
        // Tabbing away closes the menu; a pointer press inside it (which moves
        // focus off the trigger without a related target) does not.
        onBlur: event => {
          const next = event.relatedTarget
          if (!open || !(next instanceof Node) || event.currentTarget.contains(next)) return
          setOpen(false)
        },
      },
      h('button', {
        ref: triggerRef,
        type: 'button',
        className: 'dsh-chat-picker-trigger',
        'aria-haspopup': 'listbox',
        'aria-expanded': open,
        'aria-controls': open ? `${baseId}-listbox` : undefined,
        'aria-activedescendant': open && active >= 0 ? optionId(active) : undefined,
        'aria-label': `${ariaLabel}: ${currentLabel}`,
        title: currentLabel,
        onClick: () => setOpen(state => !state),
        onKeyDown,
      },
      currentGroup?.mark ?? null,
      h('span', { className: 'dsh-chat-picker-value' }, currentLabel),
      h(ChevronGlyph, { open })),
      open
        ? h('div', {
          className: 'dsh-chat-picker-menu',
          id: `${baseId}-listbox`,
          role: 'listbox',
          'aria-label': ariaLabel,
        },
          groups.map((group, groupIndex) => h('div', {
            key: `${group.label ?? 'group'}-${groupIndex}`,
            className: 'dsh-chat-picker-group',
            role: 'group',
            'aria-label': group.label,
          },
          group.label === undefined ? null : h('div', { className: 'dsh-chat-picker-group-label' },
            group.mark ?? null,
            group.label),
          group.items.map(item => {
            cursor += 1
            const index = cursor
            const selected = item.key === value
            return h('div', {
              key: item.key,
              id: optionId(index),
              role: 'option',
              'aria-selected': selected,
              className: 'dsh-chat-picker-option',
              'data-active': index === active ? '' : undefined,
              'data-selected': selected ? '' : undefined,
              onMouseEnter: () => setActive(index),
              onClick: () => choose(item),
            },
            h('span', { className: 'dsh-chat-picker-option-label' }, item.label),
            selected ? h(CheckGlyph) : null)
          }))))
        : null)
    }

    function ChevronGlyph(props) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 12,
        height: 12,
        'aria-hidden': true,
        focusable: 'false',
        className: 'dsh-chat-chevron',
        'data-open': props.open === true ? '' : undefined,
      }, h('path', {
        d: 'M4 6.2 8 10l4-3.8',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.6,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }))
    }

    function CheckGlyph() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 13,
        height: 13,
        'aria-hidden': true,
        focusable: 'false',
        className: 'dsh-chat-check',
      }, h('path', {
        d: 'M3.4 8.4 6.5 11.5 12.6 5',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.8,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }))
    }

    /** The Chat main panel. */
    function ChatPage(props) {
      const t = useMemo(() => makeT(props), [props.t])
      const data = useStore()
      const [catalog, setCatalog] = useState({ status: 'loading' })
      const [attempt, setAttempt] = useState(0)
      const [, forceRender] = useState(0)
      const [details, setDetails] = useState({})
      // What went wrong with the files the reader just chose. The lines clear
      // themselves after a while, and all of them go when the conversation changes.
      const [notices, setNotices] = useState([])
      const [reading, setReading] = useState(false)
      const [dragging, setDragging] = useState(false)
      const noticeTimer = useRef(null)
      const showNotices = useCallback(lines => {
        setNotices(lines)
        clearTimeout(noticeTimer.current)
        if (lines.length > 0) noticeTimer.current = setTimeout(() => setNotices([]), 9000)
      }, [])
      useEffect(() => () => clearTimeout(noticeTimer.current), [])
      const [pricing, setPricing] = useState(null)
      // The "back to the latest reply" control: shown while the reader has
      // scrolled away from the bottom of the transcript.
      const [jumpVisible, setJumpVisible] = useState(false)
      // OpenUI components follow the host's light/dark state through one
      // provider mounted with the panel, so every rich reply shares its tokens.
      const dark = useDarkMode()
      useLayoutEffect(() => { ensureOpenUiCss() }, [])
      const scrollRef = useRef(null)
      const inputRef = useRef(null)
      const fileRef = useRef(null)
      const composingRef = useRef(false)
      const stickToBottom = useRef(true)
      // Where our own bottom-anchor last put the scroller. A scroll event that
      // still sits there is the echo of that write, not the reader scrolling
      // away, so it can return before reading the rest of the scroll geometry.
      const pinnedTop = useRef(0)
      // A jump back to the bottom is animating: its scroll events are ours.
      const jumping = useRef(false)
      const pinToBottom = element => {
        element.scrollTop = element.scrollHeight
        pinnedTop.current = element.scrollTop
        setJumpVisible(false)
      }
      // Read once: a new conversation inherits the last rich-reply choice, and
      // the toggle keeps this reference current for the next one.
      const richPreference = useRef(loadRichPreference())

      /* ---- left column: dragged width and collapse ---------------------- */

      const [sidebar, setSidebar] = useState(loadLayout)
      const [resizing, setResizing] = useState(false)
      // Measured page width, so the panel can tell when the column no longer fits.
      // Its continuous value changes on every frame of a host sidebar animation
      // and of a window drag, but the page only makes two decisions from it:
      // `narrow` (a threshold) and the clamped column ceiling. Re-rendering the
      // whole transcript for every intermediate pixel would put React work and
      // forced scroll layout on each animation frame. So a threshold crossing
      // commits immediately and the exact width commits once the resize settles.
      const [pageWidth, setPageWidth] = useState(0)
      const pageWidthRef = useRef(0)
      const pageSettleTimer = useRef(null)
      // True while the page width is changing. Scroll events in this window
      // are layout adjustments (or the echo of our own bottom anchor), not a
      // reader scrolling away; reading scroll geometry for them forced the
      // whole transcript to lay out inside the scroll handler.
      const pageResizing = useRef(false)
      const pageRef = useRef(null)
      const asideRef = useRef(null)
      const historyContentRef = useRef(null)
      const collapseRef = useRef(null)
      const expandRef = useRef(null)
      const newChatRef = useRef(null)
      const resizeState = useRef(null)
      // Chat's own column controls render only when the frame's button could
      // not be shared (see `sharedControls`).
      const ownColumnControls = !sharedControls.enabled
      // Set by Chat's own controls only: the pressed button unmounts with the
      // column, so focus moves to the control that undoes the move. The frame's
       // shared button stays put and keeps focus itself.
      const focusAfterColumnCommit = useRef(false)

      /**
       * The column's track animation, in flight. `collapsing` and `expanding`
       * are the user's own toggle and commit the stored layout when they end;
       * `stage-collapsing` is the exit stage's transient slide, which keeps
       * the stored layout untouched because the panel is about to unmount.
       */
      const [columnAnim, setColumnAnim] = useState(null)
      const stageColumnResolve = useRef(null)

      // The column is a box the page measures, not the window: the frame's own
      // sidebars and panels change how much room Chat actually has. A layout
      // effect, so the first paint already uses the measured width.
      useLayoutEffect(() => {
        const page = pageRef.current
        if (page === null) return undefined
        const commit = width => {
          pageWidthRef.current = width
          setPageWidth(width)
        }
        // The ResizeObserver already carries the new width; using its entry
        // (rather than reading getBoundingClientRect in a rAF callback) means
        // following the host's width animation does not force a synchronous
        // layout of the transcript on every frame.
        let latest = Math.round(page.getBoundingClientRect().width)
        const apply = (width, initial = false) => {
          latest = width
          const previous = pageWidthRef.current
          if (Math.abs(previous - width) < 1) return
          const wasNarrow = previous > 0 && previous < SIDEBAR_PAGE_MIN
          const isNarrow = width > 0 && width < SIDEBAR_PAGE_MIN
          if (initial || previous === 0 || wasNarrow !== isNarrow) {
            commit(width)
            if (initial || previous === 0) return
          }
          pageResizing.current = true
          clearTimeout(pageSettleTimer.current)
          pageSettleTimer.current = setTimeout(() => {
            pageSettleTimer.current = null
            pageResizing.current = false
            if (Math.abs(pageWidthRef.current - latest) >= 1) commit(latest)
          }, 160)
        }
        apply(latest, true)
        if (typeof ResizeObserver === 'undefined') return undefined
        const observer = new ResizeObserver(entries => {
          const entry = entries[entries.length - 1]
          if (entry === undefined) return
          const box = entry.borderBoxSize
          const width = box !== undefined && box.length > 0
            ? box[0].inlineSize
            : entry.contentRect.width
          apply(Math.round(width))
        })
        observer.observe(page)
        return () => {
          observer.disconnect()
          clearTimeout(pageSettleTimer.current)
          pageSettleTimer.current = null
          pageResizing.current = false
        }
      }, [])

      const narrow = pageWidth > 0 && pageWidth < SIDEBAR_PAGE_MIN
      // A column that cannot hold its own controls is worse than none: it steps
      // aside exactly like a collapsed one, but the stored geometry is untouched.
      const showColumn = !sidebar.collapsed && !narrow
      const showHeaderControls = !showColumn
      // One value for what the column draws, what a gesture changes, what the
      // splitter announces and what a finished drag stores.
      const drawnWidth = resolveSidebarWidth(sidebar.width, pageWidth)
      const drawnMax = Math.max(SIDEBAR_MIN, sidebarCeiling(pageWidth))
      // Latest committed width, for putting the column back after a cancelled or
      // never-started gesture (an imperative write React will not undo).
      const drawnWidthRef = useRef(drawnWidth)
      useLayoutEffect(() => {
        drawnWidthRef.current = drawnWidth
      }, [drawnWidth])

      // Persist geometry after React has committed it; updaters stay pure.
      useEffect(() => {
        saveLayout({ width: sidebar.width, collapsed: sidebar.collapsed })
      }, [sidebar.width, sidebar.collapsed])

      /**
       * Write a width into the page's CSS variable without re-rendering. Live
       * drags use this: re-rendering the transcript at pointer cadence would
       * stutter, and the variable is what the column's width reads.
       * @param px - width to draw.
       */
      const previewSidebarWidth = useCallback(px => {
        const page = pageRef.current
        if (page === null) return
        page.style.setProperty('--dsh-chat-sidebar-width', `${px}px`)
      }, [])

      /** Make a width the drawn and persisted width. */
      const commitSidebarWidth = useCallback(px => {
        const width = resolveSidebarWidth(px, pageWidth)
        previewSidebarWidth(width)
        setSidebar(current => (current.width === width ? current : { ...current, width }))
      }, [pageWidth, previewSidebarWidth])

      /**
       * Collapse or reopen the left column; the width preference is kept. Both
       * directions slide the track over the host's slow transition first, like
       * the Agent column, instead of unmounting the column in one frame.
       */
      const setSidebarCollapsed = useCallback(collapsed => {
        if (sidebar.collapsed === collapsed) return
        if (collapsed) {
          if (columnAnim !== null) return
          setColumnAnim('collapsing')
          return
        }
        // Reopening mounts the column, so the stored flag flips at once; the
        // effect below then grows the track from zero before the first paint.
        setColumnAnim('expanding')
        setSidebar(current => (current.collapsed === collapsed ? current : { ...current, collapsed }))
      }, [sidebar.collapsed, columnAnim])

      const collapseColumnFromOwnControl = useCallback(() => {
        focusAfterColumnCommit.current = true
        setSidebarCollapsed(true)
      }, [setSidebarCollapsed])
      const expandColumnFromOwnControl = useCallback(() => {
        focusAfterColumnCommit.current = true
        setSidebarCollapsed(false)
      }, [setSidebarCollapsed])

      useEffect(() => {
        if (!focusAfterColumnCommit.current) return
        focusAfterColumnCommit.current = false
        const target = sidebar.collapsed ? expandRef.current : collapseRef.current
        if (target !== null && typeof target.focus === 'function') target.focus()
      }, [sidebar.collapsed])

      // The track slide itself. Width, min-width and the content box are driven
      // imperatively so the browser animates them without a render per frame;
      // only the two ends of the move are React state.
      useLayoutEffect(() => {
        if (columnAnim === null) return undefined
        const aside = asideRef.current
        const content = historyContentRef.current
        // The column stepped aside (narrow page) or never mounted: nothing to slide.
        if (aside === null || content === null) {
          const resolve = stageColumnResolve.current
          stageColumnResolve.current = null
          setColumnAnim(null)
          resolve?.(false)
          return undefined
        }
        let cancelled = false
        const duration = hostTrackMotionMs()
        const target = aside.getBoundingClientRect().width
        const pinContent = px => {
          content.style.width = `${px}px`
          content.style.boxSizing = 'border-box'
        }
        // The resting rules (min-width, inset) would stop the track at 220px.
        aside.style.minWidth = '0px'
        const release = () => {
          aside.style.minWidth = ''
          aside.style.transition = ''
          aside.style.width = ''
          content.style.transition = ''
          content.style.width = ''
          content.style.opacity = ''
        }
        const settle = () => {
          if (cancelled) return
          if (columnAnim === 'collapsing') {
            // The column unmounts on this commit; its inline styles go with it.
            setColumnAnim(null)
            setSidebar(current => (current.collapsed ? current : { ...current, collapsed: true }))
            return
          }
          if (columnAnim === 'stage-collapsing') {
            // Leave the track closed until the stage swaps the panel away.
            stageColumnSlideHook.current = null
            const resolve = stageColumnResolve.current
            stageColumnResolve.current = null
            resolve?.(true)
            return
          }
          release()
          setColumnAnim(null)
        }
        if (duration === 0) {
          if (columnAnim === 'expanding') release()
          settle()
          return () => { cancelled = true }
        }
        const ease = 'var(--ds-ease-in-out, cubic-bezier(0.4, 0, 0.2, 1))'
        const track = `width ${duration}ms ${ease}`
        if (columnAnim === 'expanding') {
          // Start closed before the first paint, then grow to the resting width.
          aside.style.transition = 'none'
          aside.style.width = '0px'
          pinContent(target)
          content.style.transition = 'none'
          content.style.opacity = '0'
          void aside.offsetWidth
          aside.style.transition = track
          aside.style.width = `${target}px`
          content.style.transition = 'opacity 150ms linear'
          content.style.opacity = '1'
        } else {
          // Hold the content at its full width so nothing re-wraps while the
          // track closes over it, and fade it out as the Agent column does.
          pinContent(target)
          content.style.transition = 'opacity 150ms linear'
          content.style.opacity = '0'
          aside.style.transition = track
          aside.style.width = '0px'
        }
        // The exit stage times its wash to end with this slide.
        if (columnAnim === 'stage-collapsing') stageColumnSlideHook.current?.(duration)
        waitForTransition(aside, 'width', duration + 160).then(settle)
        return () => { cancelled = true }
      }, [columnAnim])

      // Undo a stage slide if the exit never reached the panel switch, so the
      // column cannot be left closed while the page says it is open.
      const restoreStageColumn = useCallback(() => {
        if (columnAnim !== 'stage-collapsing') return
        const aside = asideRef.current
        const content = historyContentRef.current
        if (aside !== null && content !== null) {
          aside.style.minWidth = ''
          aside.style.transition = ''
          aside.style.width = ''
          content.style.transition = ''
          content.style.width = ''
          content.style.opacity = ''
        }
        stageColumnSlideHook.current = null
        stageColumnResolve.current = null
        setColumnAnim(null)
      }, [columnAnim])

      // The exit stage closes this column before it veils the page.
      const stageColumnRef = useRef(null)
      /**
       * The exit stage times its wash to end with this slide, so it needs to
       * know how long the slide runs. The hook is called with that length
       * once the slide is under way.
       */
      const stageColumnSlideHook = useRef(null)
      stageColumnRef.current = {
        // The frame's one sidebar button, while Chat is on screen.
        toggle: () => { setSidebarCollapsed(!sidebar.collapsed) },
        // The frame's New Session button, while Chat is on screen.
        newChat: () => { startNewChat() },
        collapse: onSlide => new Promise(resolve => {
          if (!showColumn || columnAnim !== null) {
            resolve(false)
            return
          }
          stageColumnSlideHook.current = typeof onSlide === 'function' ? onSlide : null
          stageColumnResolve.current = resolve
          setColumnAnim('stage-collapsing')
        }),
        restore: () => { restoreStageColumn() },
      }
      useEffect(() => {
        chatColumnStage.toggle = () => stageColumnRef.current.toggle()
        chatColumnStage.newChat = () => stageColumnRef.current.newChat()
        chatColumnStage.collapse = onSlide => stageColumnRef.current.collapse(onSlide)
        chatColumnStage.restore = () => stageColumnRef.current.restore()
        return () => {
          chatColumnStage.toggle = null
          chatColumnStage.newChat = null
          chatColumnStage.collapse = null
          chatColumnStage.restore = null
        }
      }, [])

      // The frame shows its own New Session button whenever the Agent column
      // is collapsed — which is always so while Chat is on screen. For parity
      // with Agent it should appear only when the column on screen (Chat's) is
      // collapsed, so the page publishes that state and the lifetime stylesheet
      // hides the button while the column is open.
      useEffect(() => {
        const root = typeof document !== 'undefined' ? document.documentElement : null
        if (root === null) return undefined
        const apply = () => {
          root.setAttribute('data-dsh-chat-column', showColumn ? 'open' : 'closed')
        }
        apply()
        return () => { root.removeAttribute('data-dsh-chat-column') }
      }, [showColumn])
      // The macOS leading seat draws its own New Session button, outside the
      // slot this plugin wraps. While Chat is on screen with its column
      // collapsed, that button starts a new chat instead of an Agent session.
      useEffect(() => {
        if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined
        const onLeadingClickCapture = event => {
          const target = event.target
          if (target === null || typeof target.closest !== 'function') return
          const button = target.closest('[data-shell-leading] button')
          if (button === null || button.hasAttribute('data-sidebar-opener')) return
          if (chatColumnStage.newChat === null || showColumn) return
          event.preventDefault()
          event.stopPropagation()
          chatColumnStage.newChat()
        }
        document.addEventListener('click', onLeadingClickCapture, true)
        return () => { document.removeEventListener('click', onLeadingClickCapture, true) }
      }, [showColumn])

      // The column can also go away by itself (the page narrowed, or the frame's
      // own sidebar opened). Content that vanishes takes its focus with it, so hand
      // it to the composer, which stays — but never steal it from somewhere else.
      const previousShowColumn = useRef(showColumn)
      useEffect(() => {
        const was = previousShowColumn.current
        previousShowColumn.current = showColumn
        if (was === showColumn || showColumn) return
        const active = typeof document === 'undefined' ? null : document.activeElement
        if (active !== null && active !== document.body) return
        const target = inputRef.current
        if (target !== null && typeof target.focus === 'function') target.focus()
      }, [showColumn])

      /**
       * Hand the column back to the committed width: a cancelled gesture must not
       * leave its last preview in the CSS variable, which React would not repair
       * (its style prop never changed). Reading the latest committed width also
       * survives a page resize landing mid-gesture.
       */
      const restoreSidebarWidth = useCallback(() => {
        previewSidebarWidth(drawnWidthRef.current)
      }, [previewSidebarWidth])

      /** Drop an in-flight gesture without committing (collapse, narrow, unmount). */
      const abortResize = useCallback(() => {
        const state = resizeState.current
        if (state === null) return
        resizeState.current = null
        cancelFrame(state.frame)
        if (typeof state.element.hasPointerCapture === 'function'
          && state.element.hasPointerCapture(state.pointerId)
          && typeof state.element.releasePointerCapture === 'function') {
          state.element.releasePointerCapture(state.pointerId)
        }
        setResizing(false)
        restoreSidebarWidth()
      }, [restoreSidebarWidth])

      // A gesture cannot outlive the column it resizes.
      useEffect(() => {
        if (showColumn) return
        abortResize()
      }, [showColumn, abortResize])
      useEffect(() => () => {
        const state = resizeState.current
        if (state === null) return
        resizeState.current = null
        cancelFrame(state.frame)
      }, [])

      const onResizeStart = useCallback(event => {
        if (event.button !== 0 || resizeState.current !== null) return
        const aside = asideRef.current
        if (aside === null) return
        event.preventDefault()
        const element = event.currentTarget
        if (typeof element.setPointerCapture === 'function') element.setPointerCapture(event.pointerId)
        resizeState.current = {
          element,
          pointerId: event.pointerId,
          startX: event.clientX,
          startWidth: aside.getBoundingClientRect().width,
          latestX: event.clientX,
          frame: null,
        }
        setResizing(true)
      }, [])

      const onResizeMove = useCallback(event => {
        const state = resizeState.current
        if (state === null || state.pointerId !== event.pointerId) return
        state.latestX = event.clientX
        if (state.frame !== null) return
        state.frame = requestFrame(() => {
          const live = resizeState.current
          if (live === null) return
          live.frame = null
          previewSidebarWidth(resolveSidebarWidth(live.startWidth + (live.latestX - live.startX), pageWidth))
        })
      }, [pageWidth, previewSidebarWidth])

      /**
       * Close the gesture and commit the width. A lost capture or a cancel has no
       * trustworthy pointer position, so it commits the last one observed instead
       * of the event's placeholder coordinates. A press that never moved is not a
       * resize: it must not pin the current (possibly conceded) width.
       * @param clientX - the release position, when the event carries a real one.
       */
      const finishResize = useCallback(clientX => {
        const state = resizeState.current
        if (state === null) return
        const position = Number.isFinite(clientX) ? clientX : state.latestX
        resizeState.current = null
        cancelFrame(state.frame)
        if (typeof state.element.hasPointerCapture === 'function'
          && state.element.hasPointerCapture(state.pointerId)
          && typeof state.element.releasePointerCapture === 'function') {
          state.element.releasePointerCapture(state.pointerId)
        }
        setResizing(false)
        if (position === state.startX) {
          // A press that never moved is not a resize: put the column back where it
          // was instead of pinning the width it happened to show.
          restoreSidebarWidth()
          return
        }
        // The last pointer position decides, not the last painted frame.
        commitSidebarWidth(state.startWidth + (position - state.startX))
      }, [commitSidebarWidth, restoreSidebarWidth])

      const onResizeEnd = useCallback(event => {
        if (resizeState.current?.pointerId !== event.pointerId) return
        finishResize(event.clientX)
      }, [finishResize])

      const onResizeCancel = useCallback(event => {
        if (event.pointerId !== undefined && resizeState.current?.pointerId !== event.pointerId) return
        finishResize(undefined)
      }, [finishResize])

      const onResizeKeyDown = useCallback(event => {
        const key = event.key
        if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return
        const aside = asideRef.current
        if (aside === null) return
        event.preventDefault()
        // Deltas start from what is on screen, and every step is clamped to the
        // room the page has, so the drawn width and the stored one stay equal.
        const current = aside.getBoundingClientRect().width
        const step = event.shiftKey ? 48 : 16
        const next = key === 'Home'
          ? SIDEBAR_MIN
          : key === 'End' ? SIDEBAR_MAX : current + (key === 'ArrowRight' ? step : -step)
        commitSidebarWidth(next)
      }, [commitSidebarWidth])


      // The model list is the Agent's own catalog: one configuration serves both.
      useEffect(() => {
        let cancelled = false
        setCatalog(current => (current.status === 'ready' ? current : { status: 'loading' }))
        Promise.resolve()
          .then(() => loadModelCatalog())
          .then(result => {
            if (cancelled) return
            if (result === undefined || result?.ok === false) {
              throw new Error(result?.error?.message ?? 'unavailable')
            }
            setCatalog({ status: 'ready', value: result.value })
          })
          .catch(error => {
            if (cancelled) return
            setCatalog({ status: 'error', message: error instanceof Error ? error.message : String(error) })
          })
        return () => { cancelled = true }
      }, [attempt])

      const ready = catalog.status === 'ready' ? catalog.value : undefined
      const selection = selectionOf(data, ready)
      const contextWindow = details[keyOf(selection)] ?? FALLBACK_CONTEXT_WINDOW
      const storedConversation = activeConversation(data)
      const model = ready === undefined ? undefined : modelOf(ready, selection)
      const reasoning = reasoningOf(model)
      // Every new conversation starts with deep thinking on (High when the model
      // offers it) and web search on; `high` covers the window before the model
      // catalog has resolved, and an unsupported level is ignored downstream.
      const conversationDefaults = {
        webSearch: true,
        reasoningEffort: defaultEffortFor(reasoning) ?? 'high',
        rich: richPreference.current,
      }
      // A new chat is a transient draft hidden from the history list until its
      // first message is sent; only then does it become a stored conversation.
      // Until then it is the one remembered new chat, so its input is kept the
      // way every other conversation's draft is.
      const draftRef = useRef(null)
      if (draftRef.current === null) draftRef.current = openNewChatDraft(selection, conversationDefaults)
      const conversation = storedConversation ?? draftRef.current
      const isNewChat = storedConversation === undefined
      const effortChoice = {
        reasoningEffort: conversation.reasoningEffort !== undefined
          ? conversation.reasoningEffort
          : selection.reasoningEffort,
      }
      const effortStopsForModel = effortStops(reasoning)
      const effort = effortSelection(effortChoice, reasoning)

      // Context windows are not part of the shared catalog; resolve them lazily.
      useEffect(() => {
        if (selection.provider === '' || selection.model === '') return undefined
        const key = keyOf(selection)
        if (details[key] !== undefined && pricing !== null) return undefined
        const controller = new AbortController()
        // Resolve inside a promise: a synchronous failure here must not take the
        // whole panel down during commit.
        Promise.resolve()
          .then(() => fetchModelDetails(selection.provider, selection.model, controller.signal))
          .then(
            value => {
              const window = value?.providers?.[0]?.models?.[0]?.details?.contextWindow
              setDetails(current => ({ ...current, [key]: Number.isFinite(window) ? window : FALLBACK_CONTEXT_WINDOW }))
              if (value?.pricing !== undefined) setPricing(value.pricing)
            },
            () => setDetails(current => ({ ...current, [key]: FALLBACK_CONTEXT_WINDOW })),
          )
        return () => controller.abort()
      }, [selection.provider, selection.model, details, pricing])

      const run = liveRuns.get(conversation.id)
      const streaming = run !== undefined
      const streamingRef = useRef(false)
      streamingRef.current = streaming
      // One short line for assistive tech when a reply starts, ends, stops or
      // fails. The transcript itself is not a live region: it would be read
      // out chunk by chunk while it streams.
      const lastMessage = conversation?.messages[conversation.messages.length - 1]
      const statusKey = streaming ? 'thinking'
        : lastMessage?.role !== 'assistant' ? ''
        : lastMessage.error !== undefined ? 'failed'
        : lastMessage.stopReason === 'aborted' ? 'stopped'
        : lastMessage.text.length > 0 ? 'done' : ''
      const [announcement, setAnnouncement] = useState('')
      useEffect(() => {
        setAnnouncement(statusKey === '' ? '' : t(`panel.announce.${statusKey}`))
      }, [statusKey, t])
      // A stop request is in flight until the stream really ends.
      const [stopping, setStopping] = useState(false)
      useEffect(() => {
        if (!streaming) setStopping(false)
      }, [streaming])
      const stop = useCallback(() => {
        if (run === undefined || stopping) return
        setStopping(true)
        run.controller.abort()
      }, [run, stopping])

      useEffect(() => {
        if (conversation === undefined || streaming) return
        if (conversation.titleGenerated === true) return
        if ((Number(conversation.titleAttempts) || 0) >= 2) return
        if (!conversation.messages.some(message => message.role === 'assistant' && message.text.length > 0)) return
        void generateTitle(conversation.id, {
          provider: conversation.provider || selection.provider,
          model: conversation.model || selection.model,
          reasoningEffort: selection.reasoningEffort,
        })
      }, [conversation?.id, conversation?.titleGenerated, conversation?.titleAttempts, streaming])

      // Only new or growing transcript content should re-anchor the view. A
      // model-list update, a draft keystroke or a measured page width must not
      // write `scrollTop` (that dispatches a scroll event which used to read
      // the whole scroll geometry again). Container-size changes keep using the
      // ResizeObserver below, which is where a growing composer is handled.
      const messagesForScroll = conversation === undefined ? [] : conversation.messages
      // Every message's size in one string: what the scroll anchor, the usage
      // figures and the turn rail each need to know "did anything change".
      const messagesSignature = messagesForScroll
        .map(message => `${message.id}:${message.text.length}:${message.reasoning?.length ?? 0}:${message.sources?.length ?? 0}`)
        .join(',')
      const lastScrollMessage = messagesForScroll[messagesForScroll.length - 1]
      const scrollSignature = [
        conversation === undefined ? '' : conversation.id,
        messagesForScroll.length,
        messagesSignature,
        lastScrollMessage === undefined ? '' : lastScrollMessage.role,
        lastScrollMessage?.searchStatus === undefined ? '' : JSON.stringify(lastScrollMessage.searchStatus),
        lastScrollMessage?.reasoningActive === true ? '1' : '0',
        lastScrollMessage?.stopReason ?? '',
        lastScrollMessage?.error ?? '',
        streaming ? 'live' : 'idle',
      ].join('|')
      useEffect(() => {
        const element = scrollRef.current
        if (element === null || !stickToBottom.current) return
        pinToBottom(element)
      }, [scrollSignature])

      // A resize (window, sidebar hand-off, growing composer) does not re-render the
      // panel; keep a bottom-anchored transcript pinned unless the user scrolled up.
      useEffect(() => {
        const element = scrollRef.current
        if (element === null || typeof ResizeObserver === 'undefined') return undefined
        const observer = new ResizeObserver(() => {
          if (stickToBottom.current) pinToBottom(element)
        })
        observer.observe(element)
        return () => observer.disconnect()
      }, [])

      const onScroll = () => {
        if (pageResizing.current || jumping.current) return
        const element = scrollRef.current
        if (element === null) return
        // The scroll event produced by our own bottom anchor is already known
        // to be at the bottom. Reading scrollHeight here during every frame of
        // a width animation forces a synchronous layout for no information.
        if (Math.abs(element.scrollTop - pinnedTop.current) < 2) return
        const stuck = element.scrollHeight - element.scrollTop - element.clientHeight < 48
        stickToBottom.current = stuck
        pinnedTop.current = element.scrollTop
        setJumpVisible(!stuck)
      }

      // Jumping back to an earlier turn is a deliberate reading position: the
      // live reply must not pull the transcript down again while it streams.
      const leaveAutoScroll = useCallback(() => { stickToBottom.current = false }, [])

      /**
       * Opening another conversation starts at its newest turn, whatever the
       * reading position in the previous one was.
       */
      const conversationId = conversation === undefined ? '' : conversation.id
      useLayoutEffect(() => {
        stickToBottom.current = true
        jumping.current = false
        setJumpVisible(false)
        showNotices([])
        const element = scrollRef.current
        if (element !== null) pinToBottom(element)
      }, [conversationId])

      // The composer keeps its own copy of the draft, so a keystroke re-renders
      // the page without touching the transcript; the conversation's copy is
      // what gets persisted.
      const [draftText, setDraftText] = useState(conversation?.draft ?? '')
      useLayoutEffect(() => { setDraftText(conversation?.draft ?? '') }, [conversationId])

      /** Return to the newest turn, and keep following a reply that is still streaming. */
      const jumpToBottom = () => {
        const element = scrollRef.current
        if (element === null) return
        stickToBottom.current = true
        setJumpVisible(false)
        jumping.current = true
        element.scrollTo({
          top: element.scrollHeight,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        })
        pinnedTop.current = element.scrollHeight
        setTimeout(() => { jumping.current = false }, 500)
      }

      const setSelection = next => {
        store.data.selection = next
        store.saveSoon()
        forceRender(value => value + 1)
      }

      const chooseEffort = next => {
        if (conversation !== undefined) {
          if (next === '') delete conversation.reasoningEffort
          else conversation.reasoningEffort = next
          conversation.updatedAt = Date.now()
        }
        // The panel-wide selection stays the fallback for older conversations.
        setSelection({
          provider: selection.provider,
          model: selection.model,
          ...(next === '' ? {} : { reasoningEffort: next }),
        })
        if (conversation !== undefined) store.emit()
      }

      const canSend = selection.provider !== '' && selection.model !== ''
      const rich = conversation?.rich === true
      /**
       * Rich replies and web search are independent: a searched rich reply cites
       * its sources as markdown links inside a text component.
       */
      const toggleRich = () => {
        if (conversation === undefined) return
        conversation.rich = conversation.rich !== true
        richPreference.current = conversation.rich === true
        saveRichPreference(conversation.rich === true)
        conversation.updatedAt = Date.now()
        store.emit()
        store.saveSoon()
      }
      const draft = draftText
      const pending = conversation?.pendingAttachments ?? []
      const hasContent = draft.trim().length > 0 || pending.length > 0
      const attachedTokens = useMemo(
        () => pending.reduce((sum, attachment) => sum + estimateTokens(attachment.content), 0),
        [pending],
      )
      const draftTokens = estimateTokens(draft) + attachedTokens
      // `field-sizing: content` grows the input in CSS; where it is missing,
      // the same is done by hand.
      useLayoutEffect(() => {
        const element = inputRef.current
        if (element === null || GROWS_BY_CSS) return
        element.style.height = 'auto'
        element.style.height = `${Math.min(element.scrollHeight, 260)}px`
      }, [draft])
      // The usage figures only change when a message, the ledger or the draft does.
      const usageBase = useMemo(
        () => (conversation === undefined ? { tokens: 0, measured: false } : conversationTokens(conversation)),
        [conversation, messagesSignature, usageRevision],
      )
      const usage = usageBase.measured
        ? { tokens: usageBase.tokens + estimateTokens(draft), measured: true }
        : usageBase
      const totals = useMemo(
        () => (conversation === undefined ? undefined : usageTotals(conversation)),
        [conversation, messagesSignature, usageRevision],
      )
      const cost = useMemo(
        () => (conversation === undefined || pricing === null ? undefined : conversationCost(conversation, pricing)),
        [conversation, messagesSignature, usageRevision, pricing],
      )
      const requestEffort = effort === '' ? undefined : effort

      /** Start over with a fresh, still-unstored new chat; the sent one is history now. */
      const resetDraft = () => {
        draftRef.current = createConversation(selection, conversationDefaults)
        store.data.newChat = draftRef.current
      }

      const onSend = () => {
        if (streaming || reading || !canSend) return
        const value = (conversation.draft ?? '').trim()
        if (value.length === 0 && (conversation.pendingAttachments ?? []).length === 0) return
        // Sending is a request for the newest turn, even after a rail jump.
        stickToBottom.current = true
        const target = conversation
        if (isNewChat) {
          // The first message is what turns a new chat into a history entry.
          store.data.conversations.unshift(target)
          store.data.activeId = target.id
          resetDraft()
        }
        setDraftText('')
        void submit(target.id, value, {
          provider: selection.provider,
          model: selection.model,
          ...(requestEffort === undefined ? {} : { reasoningEffort: requestEffort }),
        }, () => forceRender(count => count + 1))
      }

      /** Read files chosen, dropped or pasted into the composer. */
      const handleFiles = files => {
        if (conversation === undefined || files.length === 0 || reading) return
        const current = conversation.pendingAttachments ?? []
        setReading(true)
        readAttachments(files, current, t)
          .then(next => {
            conversation.pendingAttachments = next.attachments
            showNotices(next.notices)
            store.emit()
            store.saveSoon()
          })
          .finally(() => setReading(false))
      }

      const onFiles = event => {
        const files = Array.from(event.target.files ?? [])
        event.target.value = ''
        handleFiles(files)
      }

      /** Whether a drag carries files (as opposed to selected text). */
      const carriesFiles = event => {
        const types = event.dataTransfer?.types
        return types !== undefined && Array.from(types).includes('Files')
      }

      const startNewChat = useCallback(() => {
        if (isNewChat) {
          inputRef.current?.focus()
          return
        }
        // A blank new chat is only a transient state; no record is added until
        // the first message is sent. Drop any legacy empty record it replaces.
        if (conversation.messages.length === 0) {
          const index = store.data.conversations.findIndex(entry => entry.id === conversation.id)
          if (index !== -1) store.data.conversations.splice(index, 1)
        }
        // Back to the one new chat, whatever was typed into it: the button, the
        // brand lockup and the host's own New Session all land here, so they
        // share the same half-written message instead of each starting blank.
        store.data.activeId = null
        store.emit()
        store.saveSoon()
        inputRef.current?.focus()
      }, [isNewChat, conversation])

      /**
       * One entry per user turn, for the rail. The signature depends only on
       * user text, so streaming a reply does not rebuild the rail on every
       * chunk; editing a question does.
       */
      const turnSignature = useMemo(
        () => (conversation === undefined ? '' : conversation.messages
          .filter(message => message.role === 'user')
          .map(message => `${message.id}\u0000${message.text}`)
          .join('\u0001')),
        [conversation, messagesSignature],
      )
      const turns = useMemo(() => {
        if (conversation === undefined) return []
        const collected = []
        for (const message of conversation.messages) {
          if (message.role !== 'user') continue
          const turn = collected.length + 1
          const prompt = firstLine(message.text).trim()
          collected.push({
            id: message.id,
            turn,
            prompt: prompt.length === 0 ? t('panel.turn', { turn }) : clipText(prompt, 140),
          })
        }
        return collected
      }, [conversation, turnSignature, t])
      const turnOfMessage = useMemo(() => {
        const map = new Map()
        for (const turn of turns) map.set(turn.id, turn.turn)
        return map
      }, [turns])

      const hasMessages = conversation !== undefined && conversation.messages.length > 0
      const conversationTitle = conversation === undefined
        ? t('panel.title')
        : titleOf(conversation, t('panel.newChat'))
      const selectAgent = props.onSelectAgent
      const modes = useMemo(() => h(ModeTabs, {
        t,
        active: 'chat',
        onSelect: id => {
          if (id === 'agent' && typeof selectAgent === 'function') selectAgent()
        },
      }), [t, selectAgent])
      // Stable callbacks for the memoized rows: they take the message as an
      // argument, so a row never re-renders just because the page did.
      const rowHandlers = useMemo(() => ({
        onSwitchVersion: (message, target) => {
          if (message.role === 'assistant') switchReplyVersion(conversation.id, message.id, target)
          else switchVersion(conversation.id, message.id, target)
        },
        onCopy: message => copyText(readableReply(message) || message.text),
        onRegenerate: () => { void regenerate(conversation.id, requestEffort) },
        onEdit: (message, value) => { void editMessage(conversation.id, message.id, value, requestEffort) },
        onRichAction: event => {
          const next = actionMessage(event)
          if (next.length === 0 || streamingRef.current) return
          stickToBottom.current = true
          void submit(conversation.id, next, {
            provider: selection.provider,
            model: selection.model,
            ...(requestEffort === undefined ? {} : { reasoningEffort: requestEffort }),
          }, () => forceRender(count => count + 1))
        },
        onRetryPlain: () => { void regenerate(conversation.id, requestEffort, { rich: false }) },
      }), [conversation.id, requestEffort, selection.provider, selection.model])
      // What the history column draws changes only when one of these changes.
      const [historyQuery, setHistoryQuery] = useState('')
      const conversationsSignature = data.conversations
        .map(entry => historyRevision(entry))
        .join(',')
      const historyNode = useMemo(() => (showColumn
        ? renderHistory({
          t,
          data,
          modes,
          onNew: startNewChat,
          asideRef,
          contentRef: historyContentRef,
          collapseRef: ownColumnControls ? collapseRef : null,
          onCollapse: collapseColumnFromOwnControl,
          showToggle: ownColumnControls,
          animating: columnAnim,
          query: historyQuery,
          onQuery: setHistoryQuery,
        })
        : null), [
        showColumn, t, data, modes, startNewChat, ownColumnControls,
        collapseColumnFromOwnControl, columnAnim, conversationsSignature, historyQuery,
      ])
      const storageWarning = store.warning
      const noticeLines = storageWarning === null ? notices : [t(storageWarning), ...notices]
      const nearLimit = conversation !== undefined && conversation.messages.length >= LONG_CONVERSATION_MESSAGES
      const sendHint = streaming
        ? (stopping ? t('panel.stopping') : t('panel.stop'))
        : reading ? t('panel.sendReading')
        : !canSend ? t('panel.sendNoModel')
        : !hasContent ? t('panel.sendEmpty')
        : t('panel.send')
      const sendDisabled = conversation === undefined || stopping
        || (!streaming && (reading || !canSend || !hasContent))
      const draftRatio = contextWindow > 0 ? (usage.tokens + draftTokens) / contextWindow : 0

      return h(openui().ThemeProvider, {
        mode: dark ? 'dark' : 'light',
        cssSelector: '.dsh-chat-page',
      }, h('div', {
        className: 'dsh-chat-page',
        'data-dsh-chat-page': '',
        'data-chat-resizing': resizing ? '' : undefined,
        ref: pageRef,
        style: { '--dsh-chat-sidebar-width': `${drawnWidth}px` },
        // A file dropped anywhere else on the page must not navigate the window.
        onDragOver: event => { if (carriesFiles(event)) event.preventDefault() },
        onDrop: event => { if (carriesFiles(event)) event.preventDefault() },
      },
        h('div', { className: 'dsh-chat-sr-only', role: 'status', 'aria-live': 'polite' }, announcement),
        h('style', null, CHAT_PAGE_CSS),
        h('div', { className: 'dsh-chat-body' },
          historyNode,
          showColumn && columnAnim === null
            ? h(SidebarResizer, {
              t,
              dragging: resizing,
              value: drawnWidth,
              min: SIDEBAR_MIN,
              max: drawnMax,
              onStart: onResizeStart,
              onMove: onResizeMove,
              onEnd: onResizeEnd,
              onCancel: onResizeCancel,
              onReset: () => commitSidebarWidth(SIDEBAR_DEFAULT),
              onKeyResize: onResizeKeyDown,
            })
            : null,
          h('main', {
            className: 'dsh-chat-main',
            'data-rail': turns.length >= 2 ? '' : undefined,
          },
            h('header', { className: 'dsh-chat-head' },
              showHeaderControls
                ? h('div', { className: 'dsh-chat-head-leading' },
                  // With the frame's button shared, its sidebar toggle and New
                  // Session (in the caption / leading seat) cover both jobs.
                  ownColumnControls && sidebar.collapsed && !narrow
                    ? h('button', {
                      ref: expandRef,
                      type: 'button',
                      className: 'dsh-chat-icon-btn',
                      'aria-label': t('panel.expandSidebar'),
                      'aria-expanded': false,
                      'aria-controls': SIDEBAR_ID,
                      title: t('panel.expandSidebar'),
                      onClick: expandColumnFromOwnControl,
                    }, h(SidebarGlyph, { size: 16 }))
                    : null,
                  // A hidden column must not strand New chat or the Agent switch:
                  // the frame's own opener is app chrome, not part of this page.
                  ownColumnControls ? h('button', {
                    ref: newChatRef,
                    type: 'button',
                    className: 'dsh-chat-icon-btn',
                    'aria-label': t('panel.newSessionLabel'),
                    title: t('panel.newSessionLabel'),
                    onClick: startNewChat,
                  }, h(PlusGlyph)) : null)
                : null,
              h('h1', { className: 'dsh-chat-head-title', title: conversationTitle }, conversationTitle),
              h('div', { className: 'dsh-chat-head-tools' },
                renderModelPicker({
                  t,
                  catalog,
                  selection,
                  retry: () => setAttempt(value => value + 1),
                  onChange: next => setSelection(next),
                }))),
            h('div', { className: 'dsh-chat-conversation' },
              h('div', {
                className: 'dsh-chat-scroll',
                ref: scrollRef,
                onScroll,
                // A named, focusable region: a keyboard can scroll it without
                // going through the whole transcript to reach the scrollbar.
                role: 'region',
                'aria-label': t('panel.transcript'),
                tabIndex: 0,
              },
                conversation === undefined || conversation.messages.length === 0
                  ? renderEmpty({ t })
                  : conversation.messages.map((message, position) => h(MessageRow, {
                    key: message.id,
                    t,
                    message,
                    revision: messageRevision(message),
                    turn: turnOfMessage.get(message.id),
                    versions: versionCountOf(message),
                    version: versionIndexOf(message),
                    isLast: position === conversation.messages.length - 1,
                    streaming: streaming && position === conversation.messages.length - 1,
                    canEdit: !streaming,
                    canSwitch: !streaming,
                    onSwitchVersion: rowHandlers.onSwitchVersion,
                    onCopy: rowHandlers.onCopy,
                    onRegenerate: rowHandlers.onRegenerate,
                    onEdit: rowHandlers.onEdit,
                    onRichAction: rowHandlers.onRichAction,
                    onRetryPlain: rowHandlers.onRetryPlain,
                  }))),
              jumpVisible
                ? h('button', {
                  type: 'button',
                  className: 'dsh-chat-jump',
                  'aria-label': t('panel.jumpBottom'),
                  title: t('panel.jumpBottom'),
                  onClick: jumpToBottom,
                }, h(DownGlyph))
                : null,
              turns.length < 2
                ? null
                : h(TurnRail, {
                  t,
                  turns,
                  scrollerRef: scrollRef,
                  onJumpStart: leaveAutoScroll,
                  settlingRef: pageResizing,
                })),

            h('div', { className: 'dsh-chat-composer' },
              nearLimit
                ? h('div', { className: 'dsh-chat-notice dsh-chat-notice-inline', role: 'status' },
                  t('panel.longConversation', { count: conversation.messages.length }))
                : null,
              noticeLines.length === 0
                ? null
                : h('div', { className: 'dsh-chat-notices', role: 'status', 'aria-live': 'polite' },
                  h('div', { className: 'dsh-chat-notice-lines' },
                    noticeLines.map((line, index) => h('div', { className: 'dsh-chat-notice', key: `${index}:${line}` }, line))),
                  h('button', {
                    type: 'button',
                    className: 'dsh-chat-notice-close',
                    'aria-label': t('panel.dismiss'),
                    title: t('panel.dismiss'),
                    onClick: () => showNotices([]),
                  }, CloseGlyph())),
              pending.length === 0
                ? null
                : h('div', { className: 'dsh-chat-chips' },
                  pending.map((attachment, index) => h('span', {
                    key: `${attachment.name}-${index}`,
                    className: 'dsh-chat-chip',
                    title: attachment.name,
                  }, h('span', { className: 'dsh-chat-chip-name' }, attachment.name),
                  h('span', { className: 'dsh-chat-chip-size' },
                    t('panel.attachChars', { count: formatCount(attachment.content.length) }),
                    attachment.truncated === true ? ` · ${t('panel.attachCut')}` : ''),
                  h('button', {
                    type: 'button',
                    className: 'dsh-chat-chip-remove',
                    'aria-label': t('panel.attachRemove', { name: attachment.name }),
                    onClick: () => {
                      conversation.pendingAttachments.splice(index, 1)
                      store.emit()
                      store.saveSoon()
                    },
                  }, CloseGlyph())))),
              h('div', {
                className: 'dsh-chat-composer-card',
                'data-drag': dragging ? '' : undefined,
                onDragOver: event => {
                  if (!carriesFiles(event)) return
                  event.preventDefault()
                  if (!dragging) setDragging(true)
                },
                onDragLeave: event => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false)
                },
                onDrop: event => {
                  if (!carriesFiles(event)) return
                  event.preventDefault()
                  setDragging(false)
                  handleFiles(Array.from(event.dataTransfer.files ?? []))
                },
              },
                h('textarea', {
                  ref: inputRef,
                  className: 'dsh-chat-input',
                  rows: 1,
                  value: draft,
                  placeholder: streaming ? t('panel.placeholderStreaming') : t('panel.placeholder'),
                  'aria-label': t('panel.composerLabel'),
                  disabled: conversation === undefined,
                  onChange: event => {
                    if (conversation === undefined) return
                    setDraftText(event.target.value)
                    setDraft(conversation, event.target.value)
                  },
                  onCompositionStart: () => { composingRef.current = true },
                  onCompositionEnd: () => { requestFrame(() => { composingRef.current = false }) },
                  onPaste: event => {
                    const files = Array.from(event.clipboardData?.files ?? [])
                    // A pasted file (or screenshot) arrives with no text; one
                    // pasted with text keeps the text.
                    if (files.length === 0 || (event.clipboardData?.getData('text/plain') ?? '').length > 0) return
                    event.preventDefault()
                    handleFiles(files)
                  },
                  onKeyDown: event => {
                    const native = event.nativeEvent
                    // An input method still owns Enter while it is composing.
                    if (composingRef.current || native?.isComposing === true || native?.keyCode === 229) return
                    if (event.key === 'Escape') {
                      if (streaming) { event.preventDefault(); stop() }
                      return
                    }
                    // Only a bare Enter sends. While a reply streams it is a
                    // newline: the next message cannot be sent yet.
                    if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return
                    if (streaming) return
                    event.preventDefault()
                    if (canSend && hasContent && !reading) onSend()
                  },
                }),
                h('div', { className: 'dsh-chat-composer-bar' },
                  h('div', { className: 'dsh-chat-tools' },
                    reasoning.canThink
                      ? h(EffortControl, {
                        key: conversation?.id ?? 'none',
                        t,
                        stops: effortStopsForModel,
                        value: effort,
                        onChange: chooseEffort,
                      })
                      : null,
                    h('button', {
                      type: 'button',
                      className: 'dsh-chat-tool',
                      'data-on': conversation?.webSearch === true ? '' : undefined,
                      'aria-pressed': conversation?.webSearch === true,
                      title: t('panel.searchHint'),
                      onClick: () => {
                        if (conversation === undefined) return
                        conversation.webSearch = conversation.webSearch !== true
                        store.emit()
                        store.saveSoon()
                      },
                    }, GlobeGlyph(), t('panel.search')),
                    h('button', {
                      type: 'button',
                      className: 'dsh-chat-tool dsh-chat-rich-toggle',
                      'data-on': rich ? '' : undefined,
                      'aria-pressed': rich,
                      title: t('panel.richHint'),
                      onClick: toggleRich,
                    }, SparkGlyph(), t('panel.rich'))),
                  h('div', { className: 'dsh-chat-input-actions' },
                    draftTokens >= 400 || pending.length > 0
                      ? h('span', {
                        className: 'dsh-chat-draft-tokens',
                        'data-tone': draftRatio >= 0.95 ? 'danger' : draftRatio >= 0.8 ? 'warn' : undefined,
                        title: t('panel.draftTokensHint'),
                      }, t('panel.draftTokens', { tokens: formatTokens(draftTokens) }))
                      : null,
                    h('button', {
                      type: 'button',
                      className: 'dsh-chat-icon-btn dsh-chat-attach',
                      'aria-label': t('panel.attach'),
                      title: t('panel.attachHint'),
                      'aria-busy': reading ? true : undefined,
                      'data-reading': reading ? '' : undefined,
                      onClick: () => fileRef.current?.click(),
                    }, ClipGlyph()),
                    // The wrapper carries the reason, so it shows even while the
                    // button itself is disabled.
                    h('span', { className: 'dsh-chat-send-wrap', title: sendHint },
                      h('button', {
                        type: 'button',
                        className: streaming ? 'dsh-chat-send dsh-chat-send-stop' : 'dsh-chat-send',
                        'aria-label': sendHint,
                        title: sendHint,
                        'aria-busy': stopping ? true : undefined,
                        disabled: sendDisabled,
                        onClick: streaming ? stop : onSend,
                      }, streaming ? StopGlyph() : SendGlyph()))))),
              h('input', {
                ref: fileRef,
                type: 'file',
                multiple: true,
                accept: ATTACH_ACCEPT,
                className: 'dsh-chat-file-input',
                onChange: onFiles,
              }),
              hasMessages
                ? h(MetaBar, {
                  t,
                  usage,
                  contextWindow,
                  totals,
                  cost,
                  pricing,
                  model: selection.model,
                })
                : null)))))
    }

    function keyOf(selection) {
      return `${selection.provider}\u0000${selection.model}`
    }

    function selectionOf(data, catalog) {
      const stored = data.selection
      if (stored !== undefined && catalog !== undefined) {
        const group = catalog.groups?.find(entry => entry.id === stored.provider)
        if (group !== undefined && group.models.some(entry => entry.id === stored.model)) return stored
      }
      const fallback = catalog?.default
      if (fallback !== undefined && fallback !== null) return fallback
      const first = catalog?.groups?.[0]
      if (first === undefined) return { provider: '', model: '' }
      return { provider: first.id, model: first.models[0].id }
    }

    function modelOf(catalog, selection) {
      return catalog?.groups?.find(entry => entry.id === selection.provider)
        ?.models.find(entry => entry.id === selection.model)
    }

    function renderModelPicker({ t, catalog, selection, retry, onChange }) {
      if (catalog.status === 'loading') {
        return h('span', { className: 'dsh-chat-model-note' }, t('panel.modelLoading'))
      }
      if (catalog.status === 'error') {
        return h('span', { className: 'dsh-chat-model-note dsh-chat-model-error' },
          t('panel.modelError', { message: catalog.message }),
          h('button', { type: 'button', className: 'dsh-chat-inline-action', onClick: retry }, t('panel.retry')))
      }
      const groups = (catalog.value.groups ?? []).filter(group => group.models.length > 0)
      if (groups.length === 0) {
        return h('span', {
          className: 'dsh-chat-model-note',
          title: t('panel.modelEmptyHint'),
        }, t('panel.modelEmpty'))
      }
      return h(Picker, {
        ariaLabel: t('panel.model'),
        value: keyOf(selection),
        groups: groups.map(group => {
          // Only a DeepSeek route wears the whale; another provider's models
          // stay neutral instead of borrowing a brand they do not belong to.
          const branded = /deepseek/i.test(group.id) || /deepseek/i.test(group.name ?? '')
          return {
            label: group.name || group.id,
            mark: branded
              ? h(DeepSeekMark, { size: 12, className: 'dsh-chat-picker-mark' })
              : undefined,
            items: group.models.map(model => ({
              key: keyOf({ provider: group.id, model: model.id }),
              label: model.name || model.id,
            })),
          }
        }),
        onSelect: key => {
          const [provider, model] = key.split('\u0000')
          onChange({ provider, model })
        },
      })
    }

    /**
     * Selectable reasoning efforts an Agent-catalog model declares.
     * `thinking` excludes the explicit `off` level; `efforts` keeps `off` so the
     * slider can expose it as the leftmost stop.
     * @param model - catalog entry, or undefined while the catalog loads.
     * @returns the efforts plus the provider's resolving rules.
     */
    function reasoningOf(model) {
      const efforts = Array.isArray(model?.reasoning?.efforts)
        ? model.reasoning.efforts.filter(entry => entry !== null && typeof entry === 'object' && typeof entry.id === 'string')
        : []
      return {
        efforts,
        thinking: efforts.filter(entry => entry.id !== 'off'),
        defaultEffort: typeof model?.reasoning?.defaultEffort === 'string' ? model.reasoning.defaultEffort : undefined,
        canThink: efforts.some(entry => entry.id !== 'off'),
      }
    }

    /**
     * Discrete stops for the effort slider: every level the model declares, in
     * its own order, preceded by a `''` provider-default stop only when the
     * adapter declares no default level to show. This mirrors the official model
     * menu, where Off is a real choice.
     * @param info - resolved effort metadata.
     * @returns slider stops; empty when the model cannot think.
     */
    function effortStops(info) {
      if (!info.canThink) return []
      const stops = []
      if (info.defaultEffort === undefined) stops.push({ id: '', name: '', providerDefault: true })
      return stops.concat(info.efforts)
    }

    /**
     * The stop the current selection sits on: the explicit level when the model
     * offers it, else the adapter's default level, else `''` (provider default).
     */
    function effortSelection(selection, info) {
      const chosen = selection.reasoningEffort
      if (typeof chosen === 'string' && chosen.length > 0
        && info.efforts.some(entry => entry.id === chosen)) return chosen
      if (info.defaultEffort !== undefined
        && info.efforts.some(entry => entry.id === info.defaultEffort)) return info.defaultEffort
      return ''
    }

    /**
     * The level a brand-new conversation starts at: the official `high` when the
     * model offers it, else its declared default, else the highest level.
     * @param info - resolved effort metadata.
     * @returns an effort id, or undefined when the model cannot think.
     */
    function defaultEffortFor(info) {
      if (!info.canThink) return undefined
      if (info.thinking.some(entry => entry.id === 'high')) return 'high'
      if (info.defaultEffort !== undefined
        && info.thinking.some(entry => entry.id === info.defaultEffort)) return info.defaultEffort
      return info.thinking.at(-1)?.id
    }

    /** Localized name for a known effort id, falling back to the adapter's name. */
    function effortLabel(t, effort) {
      if (effort.providerDefault === true) return t('panel.effortDefault')
      const keys = {
        off: 'panel.effortOff',
        minimal: 'panel.effortMinimal',
        low: 'panel.effortLow',
        medium: 'panel.effortMedium',
        high: 'panel.effortHigh',
        max: 'panel.effortMax',
      }
      const key = keys[effort.id]
      return key === undefined ? (effort.name || effort.id) : t(key)
    }

    /** Thumb diameter; keep in step with `--dsh-chat-effort-thumb` in the CSS. */
    const EFFORT_THUMB = 20

    /**
     * Deep thinking as one control: the trigger names the feature and the level
     * it is on, and the popover's large slider carries every level the model
     * declares. `off` is the leftmost stop rather than a second switch, so
     * turning thinking off is one stop among the levels instead of a separate
     * control. The slider is a custom ARIA slider: pointer movement follows the
     * thumb continuously, releasing snaps to the nearest stop, and keyboard
     * changes snap with the same animated transition. The value stays discrete
     * (the model only has fixed efforts) while the track feels physical.
     */
    function EffortControl(props) {
      const { t, stops, value, onChange } = props
      const [open, setOpen] = useState(false)
      const [dragging, setDragging] = useState(false)
      const [dragFraction, setDragFraction] = useState(0)
      const rootRef = useRef(null)
      const triggerRef = useRef(null)
      const railRef = useRef(null)
      const pointerRef = useRef(null)
      const last = Math.max(0, stops.length - 1)
      const found = stops.findIndex(stop => stop.id === value)
      const index = found < 0 ? 0 : found
      const fraction = last === 0 ? 0 : index / last
      const shownFraction = dragging ? dragFraction : fraction
      const shownIndex = last === 0 ? 0 : Math.max(0, Math.min(last, Math.round(shownFraction * last)))
      const committed = stops[index]
      const preview = stops[shownIndex]
      const committedLabel = committed === undefined ? '' : effortLabel(t, committed)
      const label = preview === undefined ? committedLabel : effortLabel(t, preview)
      const off = committed?.id === 'off'
      const hint = `${t('panel.deepThink')} · ${committedLabel}`

      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = event => {
          if (rootRef.current !== null && rootRef.current.contains(event.target)) return
          setOpen(false)
          // The slider is about to unmount with the panel: leave the keyboard
          // on the control that reopens it (a focusable target under the
          // pointer still takes focus from the press itself).
          if (rootRef.current !== null && rootRef.current.contains(document.activeElement)) triggerRef.current?.focus()
        }
        const onKeyDown = event => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          setOpen(false)
          triggerRef.current?.focus()
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open])

      // Opening moves focus onto the slider: arrow keys work immediately.
      useEffect(() => {
        if (open) railRef.current?.focus()
      }, [open])

      // Closing mid-drag must not leave the next opening in a dragging state.
      useEffect(() => {
        if (open) return
        pointerRef.current = null
        setDragging(false)
      }, [open])

      // Tab away closes the panel; a click inside it may report no related
      // target, which must not close it.
      const onBlur = event => {
        const next = event.relatedTarget
        if (next === null) return
        if (rootRef.current !== null && rootRef.current.contains(next)) return
        setOpen(false)
      }

      const fractionAt = clientX => {
        const rail = railRef.current
        if (rail === null) return 0
        const rect = rail.getBoundingClientRect()
        if (rect.width <= 0) return 0
        return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
      }

      const commitFraction = at => {
        if (last === 0) return
        const next = Math.max(0, Math.min(last, Math.round(at * last)))
        const stop = stops[next]
        if (stop !== undefined && stop.id !== value) onChange(stop.id)
      }

      const onPointerDown = event => {
        if (last === 0) return
        if (event.pointerType === 'mouse' && event.button !== 0) return
        const rail = railRef.current
        if (rail === null) return
        event.preventDefault()
        if (typeof rail.focus === 'function') rail.focus({ preventScroll: true })
        pointerRef.current = event.pointerId
        if (typeof rail.setPointerCapture === 'function') {
          try { rail.setPointerCapture(event.pointerId) } catch { /* capture is optional */ }
        }
        setDragFraction(fractionAt(event.clientX))
        setDragging(true)
      }

      const onPointerMove = event => {
        if (pointerRef.current !== event.pointerId) return
        event.preventDefault()
        setDragFraction(fractionAt(event.clientX))
      }

      const finishDrag = (event, commit) => {
        if (pointerRef.current !== event.pointerId) return
        pointerRef.current = null
        const rail = railRef.current
        if (rail !== null && typeof rail.hasPointerCapture === 'function'
          && rail.hasPointerCapture(event.pointerId)
          && typeof rail.releasePointerCapture === 'function') {
          try { rail.releasePointerCapture(event.pointerId) } catch { /* already released */ }
        }
        const at = fractionAt(event.clientX)
        setDragFraction(at)
        setDragging(false)
        if (commit) commitFraction(at)
      }

      const onPointerUp = event => { finishDrag(event, true) }
      const onPointerCancel = event => { finishDrag(event, false) }
      const onLostPointerCapture = event => {
        if (pointerRef.current !== event.pointerId) return
        pointerRef.current = null
        setDragging(false)
      }

      const onKeyDown = event => {
        if (last === 0 || pointerRef.current !== null) return
        let next = index
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = index - 1
        else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = index + 1
        // The page keys take a bigger step than the arrows.
        else if (event.key === 'PageDown') next = index - 2
        else if (event.key === 'PageUp') next = index + 2
        else if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = last
        else return
        event.preventDefault()
        next = Math.max(0, Math.min(last, next))
        if (next === index) return
        const stop = stops[next]
        if (stop !== undefined) onChange(stop.id)
      }

      return h('div', {
        className: 'dsh-chat-effort-control',
        'data-off': off ? '' : undefined,
        ref: rootRef,
        onBlur,
      },
      h('button', {
        ref: triggerRef,
        type: 'button',
        className: 'dsh-chat-tool dsh-chat-effort-trigger',
        'data-on': off ? undefined : '',
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        'aria-label': hint,
        title: t('panel.deepThinkHint'),
        onClick: () => setOpen(state => !state),
      },
      ThinkGlyph(),
      h('span', { className: 'dsh-chat-effort-trigger-label' }, t('panel.deepThink')),
      h('span', { className: 'dsh-chat-effort-trigger-value' }, committedLabel),
      h(ChevronGlyph, { open })),
      open
        ? h('div', {
          className: 'dsh-chat-effort-popover',
          role: 'dialog',
          'aria-label': t('panel.deepThink'),
        },
        h('div', { className: 'dsh-chat-effort-head' },
          h('span', { className: 'dsh-chat-effort-title' }, t('panel.deepThink')),
          h('span', { className: 'dsh-chat-effort-current' }, label)),
        h('div', { className: 'dsh-chat-effort-slider' },
          h('div', {
            ref: railRef,
            className: 'dsh-chat-effort-rail',
            // Both the fill and the thumb are placed from this one number
            // through transforms, so their moves are compositor work.
            style: { '--dsh-chat-effort-f': shownFraction.toFixed(4) },
            role: 'slider',
            tabIndex: last === 0 ? -1 : 0,
            'aria-label': t('panel.effort'),
            'aria-orientation': 'horizontal',
            'aria-valuemin': 0,
            'aria-valuemax': last,
            'aria-valuenow': shownIndex,
            'aria-valuetext': label,
            'aria-disabled': last === 0 ? 'true' : undefined,
            'data-dragging': dragging ? '' : undefined,
            onPointerDown,
            onPointerMove,
            onPointerUp,
            onPointerCancel,
            onLostPointerCapture,
            onKeyDown,
          },
          h('div', { className: 'dsh-chat-effort-track', 'aria-hidden': 'true' },
            h('div', { className: 'dsh-chat-effort-fill' }),
            stops.map((stop, position) => {
              const at = last === 0 ? 0 : position / last
              return h('span', {
                key: `tick-${stop.id === '' ? '__default' : stop.id}`,
                className: 'dsh-chat-effort-tick',
                'data-active': position === shownIndex ? '' : undefined,
                style: { left: `${(at * 100).toFixed(3)}%` },
              })
            })),
          h('div', { className: 'dsh-chat-effort-travel', 'aria-hidden': 'true' },
            h('div', { className: 'dsh-chat-effort-thumb' }))),
          h('div', { className: 'dsh-chat-effort-stops' },
            stops.map((stop, position) => {
              const at = last === 0 ? 0 : position / last
              const inset = EFFORT_THUMB / 2
              const offset = Number((inset - EFFORT_THUMB * at).toFixed(2))
              return h('button', {
                type: 'button',
                tabIndex: -1,
                key: stop.id === '' ? '__default' : stop.id,
                className: 'dsh-chat-effort-stop',
                'data-active': position === shownIndex ? '' : undefined,
                // Thumb centre travel: half a thumb in from each end.
                style: { left: `calc(${Number((at * 100).toFixed(3))}% ${offset < 0 ? '-' : '+'} ${Math.abs(offset)}px)` },
                onClick: () => { onChange(stop.id) },
              }, effortLabel(t, stop))
            }))))
        : null)
    }

    const DAY_MS = 86_400_000

    /** Last activity of a conversation, falling back to when it was created. */
    function conversationTime(conversation) {
      if (Number.isFinite(conversation.updatedAt)) return conversation.updatedAt
      return Number.isFinite(conversation.createdAt) ? conversation.createdAt : 0
    }

    /**
     * Split conversations into the history column's sections: pinned first, then
     * by last activity — today, yesterday, the previous seven days, and earlier.
     * @param conversations - stored conversations.
     * @param t - translator for the section labels.
     * @returns ordered `{ key, label, items }` groups with newest activity first.
     */
    function groupConversations(conversations, t) {
      const sorted = conversations.slice().sort((a, b) => conversationTime(b) - conversationTime(a))
      const groups = []
      const pinned = sorted.filter(entry => entry.pinned === true)
      if (pinned.length > 0) groups.push({ key: 'pinned', label: t('panel.historyPinned'), items: pinned })

      const now = new Date()
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
      const buckets = [
        { key: 'today', label: t('panel.historyToday'), min: startOfToday },
        { key: 'yesterday', label: t('panel.historyYesterday'), min: startOfToday - DAY_MS },
        { key: 'week', label: t('panel.historyWeek'), min: startOfToday - 7 * DAY_MS },
        { key: 'earlier', label: t('panel.historyEarlier'), min: Number.NEGATIVE_INFINITY },
      ]
      const byKey = new Map()
      for (const conversation of sorted) {
        if (conversation.pinned === true) continue
        const time = conversationTime(conversation)
        const bucket = buckets.find(entry => time >= entry.min) ?? buckets[buckets.length - 1]
        if (!byKey.has(bucket.key)) byKey.set(bucket.key, { key: bucket.key, label: bucket.label, items: [] })
        byKey.get(bucket.key).items.push(conversation)
      }
      for (const bucket of buckets) {
        const group = byKey.get(bucket.key)
        if (group !== undefined) groups.push(group)
      }
      return groups
    }

    /**
     * Vertical splitter on the left column's edge.
     *
     * Pointer capture keeps the gesture on an 8px strip even when the pointer
     * outruns the column; the page owns the clamp. Keyboard follows the WAI-ARIA
     * window-splitter pattern (arrows nudge, Home/End reach the limits), so the
     * column is resizable without a pointer.
     */
    function SidebarResizer(props) {
      const { t, dragging, value, min, max, onStart, onMove, onEnd, onCancel, onKeyResize, onReset } = props
      return h('div', {
        className: 'dsh-chat-resizer',
        role: 'separator',
        tabIndex: 0,
        'aria-orientation': 'vertical',
        'aria-label': t('panel.resizeSidebar'),
        'aria-controls': SIDEBAR_ID,
        'aria-valuenow': value,
        'aria-valuemin': min,
        'aria-valuemax': max,
        title: t('panel.resizeSidebar'),
        'data-dragging': dragging ? '' : undefined,
        onPointerDown: onStart,
        onPointerMove: onMove,
        onPointerUp: onEnd,
        onPointerCancel: onCancel,
        onLostPointerCapture: onCancel,
        onDoubleClick: onReset,
        onKeyDown: onKeyResize,
      })
    }

    /* Hover marquee for clipped history text: the title and preview travel at
       a constant speed while the row's action strip shrinks their cell, then
       return to the start in one step when the pointer leaves. */
    const HISTORY_MARQUEE_MIN = 8
    const HISTORY_MARQUEE_PX_PER_MS = 0.03

    function historyMarqueeRest(element) {
      if (element === null) return
      delete element.dataset.marquee
      element.style.removeProperty('--dsh-chat-marquee-range')
      element.style.removeProperty('--dsh-chat-marquee-duration')
    }

    function historyMarqueeTravel(element) {
      if (element === null || element.dataset.marquee !== undefined) return
      const range = element.scrollWidth - element.clientWidth
      if (range <= HISTORY_MARQUEE_MIN) return
      element.style.setProperty('--dsh-chat-marquee-range', `${range}px`)
      element.style.setProperty('--dsh-chat-marquee-duration', `${Math.round(range / HISTORY_MARQUEE_PX_PER_MS)}ms`)
      element.dataset.marquee = ''
    }

    /**
     * One local history row. At rest the text keeps the full row width and the
     * row's actions are hidden. Hovering reveals the action strip in flow, so
     * the text area genuinely shrinks instead of being covered; whichever line
     * then no longer fits marquees to its far edge. The smaller preview line
     * only clips (it never scrolls); keyboard focus reveals the strip too, and
     * touch devices keep it available without a hover state.
     */
    /** What a history row draws: its title, its preview, its pin. */
    function historyRevision(conversation) {
      return `${conversation.id}:${conversation.updatedAt}:${conversation.pinned === true ? 1 : 0}`
        + `:${conversation.title.length}:${conversation.messages.length}:${conversation.messages[0]?.text.length ?? 0}`
    }

    /** The words around the first match, on one line. */
    function excerptAround(text, needle) {
      const index = text.toLowerCase().indexOf(needle)
      if (index === -1) return ''
      const from = Math.max(0, index - 24)
      const slice = text.slice(from, index + needle.length + 56).replace(/\s+/g, ' ').trim()
      return `${from > 0 ? '…' : ''}${slice}${index + needle.length + 56 < text.length ? '…' : ''}`
    }

    /**
     * Conversations whose title or any message contains the query, newest
     * first, each with the line that matched. `null` for an empty query.
     */
    function searchConversations(conversations, query) {
      const needle = query.trim().toLowerCase()
      if (needle.length === 0) return null
      const matches = []
      for (const conversation of conversations) {
        if (conversation.title.toLowerCase().includes(needle)) {
          matches.push({ conversation, excerpt: '' })
          continue
        }
        const message = conversation.messages.find(entry => entry.text.toLowerCase().includes(needle))
        if (message === undefined) continue
        matches.push({ conversation, excerpt: excerptAround(message.text, needle) })
      }
      return matches.sort((a, b) => conversationTime(b.conversation) - conversationTime(a.conversation))
    }

    const HistoryRow = React.memo(function HistoryRow({ t, data, conversation, isActive, revision, excerpt }) {
      const titleRef = useRef(null)
      const hoveredRef = useRef(false)
      const frameRef = useRef(null)
      const [renaming, setRenaming] = useState(false)
      const [titleDraft, setTitleDraft] = useState('')
      const renameRef = useRef(null)
      const title = titleOf(conversation, t('panel.newChat'))
      const sub = excerpt !== undefined && excerpt.length > 0
        ? excerpt
        : typeof conversation.title === 'string' && conversation.title.length > 0
          ? summaryOf(conversation.messages.find(message => message.role === 'user')?.text ?? '')
          : ''

      const sync = useCallback(() => {
        if (hoveredRef.current) {
          historyMarqueeTravel(titleRef.current)
        } else {
          historyMarqueeRest(titleRef.current)
        }
      }, [])

      const schedule = useCallback(() => {
        if (frameRef.current !== null) return
        frameRef.current = requestFrame(() => {
          frameRef.current = null
          sync()
        })
      }, [sync])

      useEffect(() => () => {
        cancelFrame(frameRef.current)
        frameRef.current = null
      }, [])

      // A title can change while the row stays hovered; measure the new text
      // against the already-shrunk cell instead of reusing old travel.
      useEffect(() => {
        if (!hoveredRef.current) return
        historyMarqueeRest(titleRef.current)
        schedule()
      }, [title, schedule])

      const onPointerEnter = event => {
        if (event.pointerType === 'touch') return
        hoveredRef.current = true
        schedule()
      }

      const onPointerLeave = () => {
        hoveredRef.current = false
        cancelFrame(frameRef.current)
        frameRef.current = null
        sync()
      }

      useEffect(() => {
        if (!renaming) return
        const element = renameRef.current
        if (element === null) return
        element.focus()
        element.select()
      }, [renaming])

      const startRename = () => {
        setTitleDraft(conversation.title)
        setRenaming(true)
      }

      const commitRename = () => {
        setRenaming(false)
        const value = titleDraft.trim().slice(0, 60)
        if (value === conversation.title) return
        conversation.title = value
        // A name the reader chose is final: the model must not replace it.
        conversation.titleGenerated = true
        store.emit()
        store.saveSoon()
      }

      const pinned = conversation.pinned === true
      return h('li', {
        className: 'dsh-chat-history-item',
        'data-active': isActive ? '' : undefined,
        'data-pinned': pinned ? '' : undefined,
        onPointerEnter,
        onPointerLeave,
      },
      renaming
        ? h('input', {
          ref: renameRef,
          className: 'dsh-chat-history-rename',
          value: titleDraft,
          maxLength: 60,
          'aria-label': t('panel.rename'),
          onChange: event => setTitleDraft(event.target.value),
          onBlur: commitRename,
          onKeyDown: event => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commitRename()
            } else if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              setRenaming(false)
            }
          },
        })
        : h('button', {
          type: 'button',
          className: 'dsh-chat-history-open',
          'aria-current': isActive ? 'true' : undefined,
          onClick: () => {
            data.activeId = conversation.id
            store.emit()
            store.saveSoon()
          },
        },
        h('span', { className: 'dsh-chat-history-title', ref: titleRef },
          h('span', { className: 'dsh-chat-history-travel' }, title)),
        sub.length === 0
          ? null
          : h('span', { className: 'dsh-chat-history-sub' }, sub)),
      renaming ? null : h('div', { className: 'dsh-chat-history-tools' },
        h('button', {
          type: 'button',
          className: 'dsh-chat-icon-btn dsh-chat-history-rename-btn',
          'aria-label': t('panel.rename'),
          title: t('panel.rename'),
          onClick: startRename,
        }, EditGlyph()),
        h('button', {
          type: 'button',
          className: 'dsh-chat-icon-btn dsh-chat-history-pin',
          'aria-label': pinned ? t('panel.unpin') : t('panel.pin'),
          'aria-pressed': pinned,
          title: pinned ? t('panel.unpin') : t('panel.pin'),
          onClick: () => {
            conversation.pinned = !pinned
            store.emit()
            store.saveSoon()
          },
        }, PinGlyph({ filled: pinned })),
        h('button', {
          type: 'button',
          className: 'dsh-chat-icon-btn dsh-chat-icon-btn-danger dsh-chat-history-delete',
          'aria-label': t('panel.deleteChat'),
          title: t('panel.deleteChat'),
          onClick: () => {
            const index = data.conversations.findIndex(entry => entry.id === conversation.id)
            if (index === -1) return
            const running = liveRuns.get(conversation.id)
            if (running !== undefined) {
              running.controller.abort()
              liveRuns.delete(conversation.id)
            }
            data.conversations.splice(index, 1)
            if (data.activeId === conversation.id) data.activeId = data.conversations[0]?.id ?? null
            drafts.delete(conversation.id)
            // Deleting is the way out of a full store: try the whole copy again.
            store.trimmed = false
            store.emit()
            store.saveSoon()
          },
        }, TrashGlyph())))
    })

    function renderHistory({ t, data, onNew, modes, asideRef, contentRef, collapseRef, onCollapse, animating, showToggle, query, onQuery }) {
      return h('aside', {
        id: SIDEBAR_ID,
        className: 'dsh-chat-history',
        'aria-label': t('panel.nav'),
        ref: asideRef,
        'data-column-anim': animating ?? undefined,
      },
        // One box holds everything the column draws. While the track slides,
        // this box keeps its full width (so nothing re-wraps) and fades, the
        // same way the Agent column's content does during its collapse.
        h('div', { className: 'dsh-chat-history-content', ref: contentRef },
        h('div', { className: 'dsh-chat-rail-brand' },
          // The lockup is a New chat shortcut, as the shell's own brand row is
          // a New Session shortcut: the pointer is the only affordance. It is a
          // sibling of the collapse toggle (never its parent) and lives in its
          // own row above the mode switch, so it can neither overlap the New
          // chat button below nor fire together with it.
          h('button', {
            type: 'button',
            className: 'dsh-chat-brand',
            'aria-label': t('panel.newSessionLabel'),
            onClick: onNew,
          },
          h('span', { className: 'dsh-chat-brand-identity' },
            h('span', { className: 'dsh-chat-brand-mark' }, h(DeepSeekMark, { size: 24 })),
            h(BrandWordmark, { size: 24 }),
            h('span', { className: 'dsh-chat-brand-mode' }, t('panel.title')))),
          showToggle ? h('button', {
            ref: collapseRef,
            type: 'button',
            className: 'dsh-chat-icon-btn dsh-chat-sidebar-toggle',
            'aria-label': t('panel.collapseSidebar'),
            'aria-expanded': true,
            'aria-controls': SIDEBAR_ID,
            title: t('panel.collapseSidebar'),
            onClick: onCollapse,
          }, h(SidebarGlyph, { size: 16 })) : null),
        modes,
        h('button', {
          type: 'button',
          className: 'dsh-chat-new',
          onClick: onNew,
        }, h(NewSessionGlyph, { size: 14 }), h('span', { className: 'dsh-chat-new-label' }, t('panel.newSession'))),
        data.conversations.length === 0
          ? h('p', { className: 'dsh-chat-history-empty' }, t('panel.historyEmpty'))
          : h(React.Fragment, null,
            h('div', { className: 'dsh-chat-history-search' },
              h(SearchGlyph),
              h('input', {
                type: 'text',
                role: 'searchbox',
                className: 'dsh-chat-history-search-input',
                value: query,
                placeholder: t('panel.historySearch'),
                'aria-label': t('panel.historySearch'),
                onChange: event => onQuery(event.target.value),
                onKeyDown: event => {
                  if (event.key !== 'Escape' || query.length === 0) return
                  event.preventDefault()
                  event.stopPropagation()
                  onQuery('')
                },
              }),
              query.length === 0
                ? null
                : h('button', {
                  type: 'button',
                  className: 'dsh-chat-icon-btn dsh-chat-history-search-clear',
                  'aria-label': t('panel.historySearchClear'),
                  title: t('panel.historySearchClear'),
                  onClick: () => onQuery(''),
                }, CloseGlyph())),
            renderHistoryList(t, data, query)))
        )
    }

    /** The grouped history, or the flat result list while a search is running. */
    function renderHistoryList(t, data, query) {
      const row = (conversation, excerpt) => h(HistoryRow, {
        key: conversation.id,
        t,
        data,
        conversation,
        isActive: conversation.id === data.activeId,
        revision: `${historyRevision(conversation)}:${excerpt ?? ''}`,
        excerpt,
      })
      const matches = searchConversations(data.conversations, query)
      if (matches !== null) {
        return matches.length === 0
          ? h('p', { className: 'dsh-chat-history-empty' }, t('panel.historySearchEmpty'))
          : h('div', { className: 'dsh-chat-history-groups' },
            h('div', { className: 'dsh-chat-history-group-label', role: 'heading', 'aria-level': 3 },
              t('panel.historySearchCount', { count: matches.length })),
            h('ul', { className: 'dsh-chat-history-list' },
              matches.map(match => row(match.conversation, match.excerpt))))
      }
      return h('div', { className: 'dsh-chat-history-groups' },
        groupConversations(data.conversations, t).map(group => h('section', {
          key: group.key,
          className: 'dsh-chat-history-group',
        },
        h('div', { className: 'dsh-chat-history-group-label', role: 'heading', 'aria-level': 3 }, group.label),
        h('ul', { className: 'dsh-chat-history-list' }, group.items.map(conversation => row(conversation))))))
    }

    function renderEmpty({ t }) {
      return h('div', { className: 'dsh-chat-empty' },
        h('div', { className: 'dsh-chat-empty-headline' },
          h(DeepSeekMark, { size: 34 }),
          h('h2', { className: 'dsh-chat-empty-title' }, t('panel.emptyTitle'))))
    }

    /** Ring showing how much of the model's context window the conversation uses. */
    function ContextRing(props) {
      const radius = 6.5
      const circumference = 2 * Math.PI * radius
      const ratio = Number.isFinite(props.ratio) ? props.ratio : 0
      // A hair of progress keeps a non-empty conversation from reading as empty.
      const fill = ratio <= 0 ? 0 : Math.min(1, Math.max(0.04, ratio))
      return h('svg', {
        className: 'dsh-chat-ring',
        viewBox: '0 0 16 16',
        width: 16,
        height: 16,
        'data-tone': props.tone ?? 'normal',
        'aria-hidden': true,
        focusable: 'false',
      },
      h('circle', {
        className: 'dsh-chat-ring-track', cx: 8, cy: 8, r: radius, fill: 'none', 'stroke-width': 2.4,
      }),
      h('circle', {
        className: 'dsh-chat-ring-fill',
        cx: 8,
        cy: 8,
        r: radius,
        fill: 'none',
        'stroke-width': 2.4,
        'stroke-linecap': 'round',
        'stroke-dasharray': circumference.toFixed(2),
        'stroke-dashoffset': (circumference * (1 - fill)).toFixed(2),
      }))
    }

    /**
     * One quiet line under the composer for context, tokens, and cost; its
     * popover carries the breakdown that used to sit in two separate rows.
     */
    function MetaBar(props) {
      const { t, usage, contextWindow, totals, cost, pricing, model } = props
      const [open, setOpen] = useState(false)
      const rootRef = useRef(null)
      const toggleRef = useRef(null)
      // The popover closes like every other one on the page: a click outside
      // it, or Escape (which hands focus back to the toggle when it was inside).
      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = event => {
          if (rootRef.current !== null && rootRef.current.contains(event.target)) return
          setOpen(false)
        }
        const onKeyDown = event => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          if (rootRef.current !== null && rootRef.current.contains(document.activeElement)) toggleRef.current?.focus()
          setOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open])
      const currency = pricing?.currency ?? '¥'
      const ratio = contextWindow > 0 ? Math.min(1, usage.tokens / contextWindow) : 0
      const rounded = Math.round(ratio * 100)
      const percentNumber = rounded === 0 && usage.tokens > 0 ? '<1' : String(rounded)
      const tone = ratio >= 0.9 ? 'danger' : ratio >= 0.7 ? 'warn' : 'normal'
      const measured = usage.measured === true
      const hasUsage = totals !== undefined && totals.requests > 0
      const priced = hasUsage && cost !== undefined && cost.priced > 0
      const unpriced = hasUsage && cost !== undefined && cost.unpriced > 0
      const unpricedLabel = unpriced && Array.isArray(cost.unpricedModels)
        ? cost.unpricedModels.map(entry => entry.model || entry.provider || '?').join(', ')
        : (model ?? '')
      const parts = []
      if (hasUsage) parts.push(`${formatTokens(totals.total)} tokens`)
      if (priced) parts.push(`≈ ${formatCost(cost.cost, currency)}`)
      const percentText = measured ? `${percentNumber}%` : `~${percentNumber}%`
      const title = t('panel.usageHint', {
        percent: measured ? percentNumber : `~${percentNumber}`,
        used: formatTokens(usage.tokens),
        window: formatTokens(contextWindow),
      })
      const row = (label, value) => h('div', { className: 'dsh-chat-usage-row', key: label },
        h('span', { className: 'dsh-chat-usage-key' }, label),
        h('span', { className: 'dsh-chat-usage-value' }, value))

      const rows = []
      if (hasUsage) {
        rows.push(row(t('panel.usageInput'), formatTokens(totals.input)))
        if (totals.cacheRead > 0) {
          rows.push(row(t('panel.usageCacheRead'), `${formatTokens(totals.cacheRead)} · ${formatPercent(totals.hitRate)}`))
        }
        if (totals.cacheWrite > 0) rows.push(row(t('panel.usageCacheWrite'), formatTokens(totals.cacheWrite)))
        rows.push(row(t('panel.usageOutput'), formatTokens(totals.output)))
        if (totals.reasoning > 0) rows.push(row(t('panel.usageReasoning'), formatTokens(totals.reasoning)))
        rows.push(row(t('panel.usageTotal'), formatTokens(totals.total)))
        if (totals.callsKnown && totals.calls > 0) {
          rows.push(row(t('panel.usageCalls'), formatCount(totals.calls)))
        }
        if (totals.titles > 0) rows.push(row(t('panel.usageTitleCalls'), formatCount(totals.titles)))
        rows.push(row(t('panel.usageCost'), priced
          ? `≈ ${formatCost(cost.cost, currency)}`
          : t('panel.usageUnpriced', { model: unpricedLabel })))
        if (priced && unpriced) rows.push(row(t('panel.usageUnpricedModels'), unpricedLabel))
      }

      return h('div', { className: 'dsh-chat-meta', ref: rootRef },
        h('button', {
          ref: toggleRef,
          type: 'button',
          className: 'dsh-chat-meta-toggle',
          title,
          'aria-label': title,
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          'aria-controls': open ? 'dsh-chat-usage-pop' : undefined,
          onClick: () => setOpen(value => !value),
        },
        h(ContextRing, { ratio, tone }),
        h('span', { className: 'dsh-chat-meta-text' },
          h('span', { className: 'dsh-chat-meta-percent' }, percentText),
          parts.length === 0
            ? null
            : h('span', { className: 'dsh-chat-meta-parts' }, parts.join(' · '))),
        h(ChevronGlyph, { open })),
        open
          ? h('div', { className: 'dsh-chat-usage-pop', id: 'dsh-chat-usage-pop', role: 'dialog', 'aria-label': t('panel.usage') },
            h('div', { className: 'dsh-chat-usage-head' },
              h('span', { className: 'dsh-chat-usage-title' }, t('panel.context')),
              h('span', { className: 'dsh-chat-usage-context' },
                `${percentText} · ${formatTokens(usage.tokens)} / ${formatTokens(contextWindow)}`)),
            rows.length === 0
              ? null
              : h('div', { className: 'dsh-chat-usage-section' },
                h('div', { className: 'dsh-chat-usage-title' }, t('panel.usage')),
                h('div', { className: 'dsh-chat-usage-rows' }, rows)))
          : null)
    }

    /**
     * Localized progress line for one search phase.
     * @param t - translator from the panel props.
     * @param status - transient `{ kind: 'start' | 'round' | 'read', round?, count? }`.
     * @returns the progress text, or an empty string for an unknown shape.
     */
    function searchStatusText(t, status) {
      if (status === null || typeof status !== 'object') return ''
      if (status.kind === 'round') {
        const base = t('panel.searchRound', {
          round: Number.isFinite(status.round) ? status.round : 1,
          count: Number.isFinite(status.count) ? status.count : 0,
        })
        return Number.isFinite(status.reused) && status.reused > 0
          ? `${base} · ${t('panel.searchReused', { count: status.reused })}`
          : base
      }
      if (status.kind === 'read') {
        return status.host ? t('panel.searchReading', { host: status.host }) : t('panel.searchRead')
      }
      if (status.kind === 'reused') {
        return t('panel.searchReusedOnly', { count: Number.isFinite(status.count) ? status.count : 0 })
      }
      if (status.kind === 'found') {
        return t('panel.searchFound', { count: Number.isFinite(status.count) ? status.count : 0 })
      }
      if (status.kind === 'error') {
        return t('panel.searchError', { message: text(status.message) || '—' })
      }
      return t('panel.searchStarting')
    }

    /* ------------------------------------------------------------------ *
     * Rich replies (OpenUI)
     *
     * A rich turn asks the model for an OpenUI Lang program instead of prose and
     * draws it with the official renderer + component library. The renderer only
     * draws a tree rooted at `root`: plain text, fenced code and orphan
     * statements render nothing and may report no error at all, so the message
     * decides on its own whether a usable root arrived and falls back to the
     * ordinary Markdown transcript when it did not.
     * ------------------------------------------------------------------ */

    /**
     * The chat preamble.
     *
     * The official chat library expects every reply to be one Card; that is the
     * layout the OpenUI chat surface is designed around. The plugin keeps the
     * official chat prompt options and adds only the rules it needs for this
     * host: images still require a real URL from a tool result or the user, and
     * the plugin's Diagram component is available for flow/architecture answers.
     */
    const RICH_PREAMBLE = 'You are a chat assistant. Let the question decide the content and depth of the answer, '
      + 'and use the chat card layout and its chat components; a short answer is a short Card. '
      + 'Images are optional: use them when a real image URL from a tool result or the user clearly helps, '
      + 'and skip them when the answer reads better without images.'

    /**
     * The plugin adds one example on top of the official chat examples: a
     * Diagram nested in the reply Card. The rest of the examples and rules come
     * from openuiChatPromptOptions so the model sees the same rich chat patterns
     * as the official AgentInterface.
     */
    const RICH_EXAMPLES = [
      `Example - flow diagram inside a chat card (drawn by the interface, no image URL):

root = Card([diagram])
diagram = Diagram([n1, n2, n3], [e1, e2], "down", "How a web answer is assembled")
n1 = DiagramNode("search", "Search", "Find candidate pages")
n2 = DiagramNode("read", "Read", "Open the page that matters")
n3 = DiagramNode("answer", "Answer", "Cite what was used", "accent")
e1 = DiagramEdge("search", "read")
e2 = DiagramEdge("read", "answer")`,
    ]

    /**
     * Plugin rules appended to the official chat rules. They keep the strict
     * image-source policy (no copied example URLs or placeholder services), make
     * images optional rather than mandatory, and teach the custom Diagram.
     */
    const RICH_RULES = [
      'The image URLs shown in the examples are illustrative only: never copy, reuse, or adapt one of them. For a real answer use only image URLs returned by a tool result or supplied by the user; if no relevant real image URL is available, compose without images — cards, icons, charts and text still make rich layouts.',
      'Use images when they genuinely help, not on every turn: when a web_fetch result lists real content images with alt text, caption, and section, choose one or two that clearly match the place, product, person, or point being explained and place them beside that content with ImageBlock, ImageGallery, or the relevant card block. Prefer content photos over logos, icons, avatars, menus and tracking images; skip images that do not clearly fit.',
      'When web tools are enabled and a real picture would clearly improve the answer, open a promising result with web_fetch even if its text excerpt is enough; the fetch result lists real images for that page. Do not fetch solely for an image when the answer does not need one.',
      'Use Diagram only for a process, flow, architecture, or relationship that reads better as boxes and arrows than as a list; it is a small vector diagram drawn by the interface and needs no image URL. Put it inside the response Card (directly or inside a SectionItem/TabItem), keep it compact (about 3-10 nodes), and prefer Steps, a table, a chart, or a real image when one of those fits better.',
      'For web citations keep the plugin format: cite the sources actually used as markdown links [1](https://exact-url) inside TextContent or MarkDownRenderer, and do not pass a separate sources list or Card sources; the host already shows the source list. Copy the exact URL the tools returned and never invent or shorten one.',
      'Earlier assistant messages in this conversation may use the older general-purpose layout (Stack, Card with a variant, Modal); those components are legacy and are not part of the chat library. New replies must use this chat library and its Card root; do not copy the legacy component names or shapes.',
    ]

    /** The generated instructions, built once per page load. */
    let richPrompt
    function richSystemPrompt() {
      if (richPrompt !== undefined) return richPrompt
      const library = openui()
      const options = library.openuiChatPromptOptions
      const officialRules = options.additionalRules.filter(rule => !/pass sources on card/i.test(rule))
      richPrompt = library.openuiChatLibrary.prompt({
        ...options,
        preamble: RICH_PREAMBLE,
        inlineMode: false,
        examples: [...options.examples, ...RICH_EXAMPLES],
        additionalRules: [...officialRules, ...RICH_RULES],
      })
      return richPrompt
    }

    /**
     * Name the components the previous rich answer used.
     *
     * The prompt already says "do not reuse the layout", but the model sees a
     * long transcript and does not reliably notice its own pattern. One short
     * suffix at the end of the system prompt makes the pattern concrete and is
     * read after the component catalog, which is where recency matters.
     *
     * @param history - prior turns, excluding the reply being written.
     * @returns a prompt suffix, or an empty string when there is no prior program.
     */
    function richTurnHint(history) {
      for (let index = history.length - 1; index >= 0; index -= 1) {
        const message = history[index]
        if (message.role !== 'assistant' || message.format !== 'openui') continue
        if (typeof message.text !== 'string') continue
        const used = []
        for (const line of message.text.split('\n')) {
          const match = /^\s*[A-Za-z_$][\w$]*\s*=\s*([A-Z][A-Za-z0-9]*)\s*\(/.exec(line)
          if (match !== null && !used.includes(match[1])) used.push(match[1])
        }
        if (used.length === 0) return ''
        return `\n\n## This Turn's Shape\nYour previous rich answer used: ${used.slice(0, 8).join(', ')}. Do not reuse that layout or open with a title, header, or summary callout. Choose a different component family if it fits the content better.`
      }
      return ''
    }

    /**
     * Split a reply into the program and the prose around it.
     *
     * The prompt asks for the program alone, but two shapes are common enough to
     * accept rather than spend a fallback turn on: a reply wrapped in a Markdown
     * fence, and a reply that keeps a sentence or a summary outside the fence.
     * The prose is worth keeping — dropping it silently is how an answer loses
     * its opening line and its conclusion.
     *
     * @param value - raw reply text.
     * @returns `{ before, program, after }`, prose possibly empty.
     */
    function splitProgram(value) {
      const trimmed = value.trim()
      const fenced = /^```[\w-]*[ \t]*\r?\n([\s\S]*?)\r?\n?```[ \t]*$/m.exec(trimmed)
      if (fenced !== null && looksLikeProgram(fenced[1])) {
        return {
          before: trimmed.slice(0, fenced.index).trim(),
          program: fenced[1],
          after: trimmed.slice(fenced.index + fenced[0].length).trim(),
        }
      }
      if (trimmed.startsWith('```')) return { before: '', program: unfenceProgram(value), after: '' }
      // A tool-enabled step can leave a visible preamble before the final
      // program, and the chat prompt asks for a bare program (no fence). Split
      // at the first program statement outside a code fence so that preamble
      // stays prose instead of making the whole reply fail to parse.
      let offset = 0
      let inFence = false
      for (const line of trimmed.split('\n')) {
        if (/^\s*```/.test(line)) {
          inFence = !inFence
        } else if (!inFence && /^\s*(?:root|[A-Za-z_$][\w$]*)\s*=\s*[A-Za-z_$][\w$]*\s*\(/.test(line)) {
          if (offset > 0) {
            const before = trimmed.slice(0, offset).trim()
            if (before.length > 0) {
              return { before, program: trimmed.slice(offset).trim(), after: '' }
            }
          }
          break
        }
        offset += line.length + 1
      }
      return { before: '', program: value, after: '' }
    }

    /**
     * Drop a Markdown code fence the model wrapped the program in. The prompt
     * asks for none, but a fenced reply is common enough that accepting it beats
     * spending a fallback turn.
     * @param value - raw reply text.
     * @returns the program without its opening and closing fence lines.
     */
    function unfenceProgram(value) {
      const trimmed = value.trim()
      if (!trimmed.startsWith('```')) return value
      const lines = trimmed.split('\n')
      const body = lines.slice(1)
      if (body.length > 0 && body[body.length - 1].trim() === '```') body.pop()
      return body.join('\n')
    }

    /** Whether a reply carries at least one OpenUI Lang statement. */
    function looksLikeProgram(value) {
      return /^\s*(?:root|[A-Za-z_$][\w$]*)\s*=\s*[A-Za-z_$][\w$]*\s*\(/m.test(value)
    }

    /**
     * Readable text of a reply, for the title summary and the copy action.
     * A rich reply is a program, so its quoted strings are the closest thing to
     * the prose the user actually read.
     * @param message - assistant message.
     * @returns prose, never the raw program.
     */
    function readableReply(message) {
      if (message.format !== 'openui') return message.text
      const pieces = []
      const pattern = /"((?:[^"\\]|\\.)*)"/g
      let match
      while ((match = pattern.exec(message.text)) !== null) {
        const text = match[1].replace(/\\(["\\])/g, '$1').trim()
        if (text.length > 0) pieces.push(text)
        if (pieces.join(' ').length > 600) break
      }
      return pieces.join(' · ')
    }

    /** The last rich-reply choice, so a new conversation starts where you left off. */
    function loadRichPreference() {
      try {
        return window.localStorage.getItem(RICH_KEY) === '1'
      } catch {
        return false
      }
    }

    function saveRichPreference(value) {
      try {
        window.localStorage.setItem(RICH_KEY, value ? '1' : '0')
      } catch {
        /* storage denied: the choice lasts for this page only */
      }
    }

    /**
     * Whether the host currently draws the dark theme. The panel follows the
     * same body attribute its stylesheet keys on, without polling.
     */
    function useDarkMode() {
      const read = () => typeof document !== 'undefined'
        && document.body !== null
        && document.body.hasAttribute('data-ds-dark-theme')
      const [dark, setDark] = useState(read)
      useEffect(() => {
        if (typeof document === 'undefined' || document.body === null) return undefined
        const observer = new MutationObserver(() => setDark(read()))
        observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] })
        return () => observer.disconnect()
      }, [])
      return dark
    }

    /** Catches a renderer crash so one bad program cannot blank the panel. */
    class RichBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failed: false }
      }

      static getDerivedStateFromError() {
        return { failed: true }
      }

      componentDidCatch(error) {
        reportDiag('openui-render-failed', error instanceof Error ? error.message : String(error))
        if (typeof this.props.onFail === 'function') this.props.onFail()
      }

      render() {
        if (this.state.failed) return this.props.fallback ?? null
        return this.props.children
      }
    }

    /**
     * One assistant reply drawn as an interface, or the readable fallback when
     * the model returned something the renderer cannot draw.
     */
    function RichAnswer(info) {
      const { t, message, streaming, onAction, onRetryPlain } = info
      const [rooted, setRooted] = useState(false)
      const [empty, setEmpty] = useState(false)
      const [crashed, setCrashed] = useState(false)
      const hostRef = useRef(null)
      const text = message.text
      // A reply may keep a sentence before the program and a summary after it;
      // those lines are prose the reader should see, not output to drop.
      const parts = useMemo(() => splitProgram(text), [text])
      const program = looksLikeProgram(parts.program)
      const done = streaming !== true
      // A usable reply is either a program the renderer rooted, or prose (drawn
      // by the Markdown renderer). Anything else falls back with a retry.
      const fallback = done && text.length > 0 && (crashed || (rooted ? false : empty))
      const prose = (body, position) => (body.length === 0
        ? null
        : h('div', { className: `dsh-chat-rich-prose dsh-chat-rich-prose-${position}` },
          renderMarkdown(body, t, message.sources)))

      // The renderer draws only a `root` tree and reports nothing for prose, so
      // "nothing was drawn" is measured on the node rather than trusted to a prop.
      useLayoutEffect(() => {
        if (!done) return
        const node = hostRef.current
        const drawn = node !== null && (
          node.textContent.trim().length > 0
          || node.querySelector('svg, img, canvas, table, input, button, select, textarea') !== null
        )
        setEmpty(current => (current === !drawn ? current : !drawn))
      }, [done, text, rooted, crashed])

      const fallbackNode = () => {
        if (!program) {
          // The model chose a prose answer; draw it the way every reply is drawn.
          return renderMarkdown(text, t, message.sources)
        }
        return h('div', { className: 'dsh-chat-rich-fallback' },
          h('div', { className: 'dsh-chat-rich-fallback-title' }, t('panel.richFailed')),
          h('div', { className: 'dsh-chat-rich-fallback-hint' }, t('panel.richFailedHint')),
          typeof onRetryPlain === 'function'
            ? h('button', {
              type: 'button',
              className: 'dsh-chat-rich-retry',
              onClick: onRetryPlain,
            }, t('panel.richRetryPlain'))
            : null,
          h('details', { className: 'dsh-chat-rich-raw' },
            h('summary', null, t('panel.richRaw')),
            h('pre', null, text)))
      }

      return h('div', { className: 'dsh-chat-rich' },
        prose(parts.before, 'lead'),
        h('div', { className: 'dsh-chat-rich-canvas', ref: hostRef },
          fallback
            ? null
            : h(RichBoundary, {
              fallback: null,
              onFail: () => setCrashed(true),
            },
            h(openui().Renderer, {
              library: message.richLibrary === 'chat'
                ? openui().openuiChatLibrary
                : openui().legacyOpenuiLibrary(),
              response: parts.program,
              isStreaming: streaming === true,
              onParseResult: result => {
                const next = result !== null && result !== undefined
                  && result.root !== null && result.root !== undefined
                setRooted(current => (current === next ? current : next))
              },
              onAction: event => {
                if (typeof onAction === 'function') onAction(event)
              },
              onError: errors => {
                if (!Array.isArray(errors) || errors.length === 0) return
                if (done) reportDiag('openui-errors', JSON.stringify(errors.map(error => error.code ?? error.message)))
              },
            }))),

        fallback ? fallbackNode() : null,
        prose(parts.after, 'trail'))
    }

    /**
     * Turn a renderer action into the next user turn: the component already chose
     * the wording, so it is sent as typed.
     * @param event - `LibraryActionEvent` from the renderer.
     * @returns the message to send, or an empty string when the action carries none.
     */
    function actionMessage(event) {
      if (event === null || typeof event !== 'object') return ''
      const direct = typeof event.humanFriendlyMessage === 'string' ? event.humanFriendlyMessage : ''
      if (direct.trim().length > 0) return direct.trim().slice(0, 2000)
      const params = event.params !== null && typeof event.params === 'object' ? event.params : {}
      for (const key of ['label', 'title', 'value', 'message', 'prompt']) {
        if (typeof params[key] === 'string' && params[key].trim().length > 0) return params[key].trim().slice(0, 2000)
      }
      return ''
    }

    /**
     * A primitive that changes whenever anything a row draws has changed.
     * Messages are mutated in place while a reply streams, so a memoized row
     * cannot compare its `message` prop by reference: it compares this.
     */
    function messageRevision(message) {
      return [
        message.text.length,
        message.reasoning?.length ?? 0,
        message.sources?.length ?? 0,
        message.searchQueries?.length ?? 0,
        message.searchReads?.length ?? 0,
        message.searchRounds ?? 0,
        message.reasoningMs ?? 0,
        message.reasoningActive === true ? 1 : 0,
        message.searchStatus === undefined ? '' : JSON.stringify(message.searchStatus),
        message.error ?? '',
        message.stopReason ?? '',
        message.leakedToolCall === true ? 1 : 0,
        message.webSearchFailed === true ? 1 : 0,
        message.format ?? '',
        message.variant ?? '',
        message.variants?.length ?? 0,
        message.attachments?.length ?? 0,
      ].join(':')
    }

    /**
     * One transcript row. Memoized: the callbacks it is given are stable and
     * take the message as an argument, so a row re-renders only when its
     * `revision` (or one of its flags) changes — not on every streamed chunk
     * of some other row, and not on every keystroke in the composer.
     */
    const MessageRow = React.memo(function MessageRow(info) {
      const {
        t, message, turn, versions, version, isLast, streaming, canEdit, canSwitch,
        onCopy, onRegenerate, onEdit, onSwitchVersion, onRichAction, onRetryPlain,
      } = info
      const [copied, setCopied] = useState(false)
      const [showReasoning, setShowReasoning] = useState(streaming === true)
      const [showSources, setShowSources] = useState(false)
      const [editing, setEditing] = useState(false)
      const [draft, setDraft] = useState('')
      const editRef = useRef(null)
      const rowRef = useRef(null)
      const editButtonRef = useRef(null)
      const reasoningRef = useRef(null)
      const sourcesRef = useRef(null)
      const reasoningPinned = useRef(false)
      const sourcesPinned = useRef(false)
      const sourcesAutoOpened = useRef(false)
      const sawSources = useRef(false)
      const answerStarted = useRef(false)
      const wasStreaming = useRef(streaming === true)
      const isUser = message.role === 'user'
      const rich = !isUser && message.format === 'openui'
      // Providers may prefix reasoning with a private `<signature>` block; that
      // metadata is not readable text and must not reach the transcript.
      const reasoning = reasoningText(message.reasoning)
      const sources = message.sources ?? []
      const reads = message.searchReads ?? []
      const rounds = Number(message.searchRounds) || 0
      const cited = useMemo(
        () => (isUser ? new Set() : citedIndexes(message.text, sources)),
        [isUser, message.text, sources],
      )
      const reasoningActive = streaming === true && message.reasoningActive === true
      const reasoningSummaryText = useMemo(
        () => (reasoning.length === 0 ? '' : reasoningSummary(reasoning, reasoningActive)),
        [reasoning, reasoningActive],
      )
      const reasoningTime = reasoningDuration(message.reasoningMs, t)
      const reasoningTitle = reasoningActive && reasoning.length > 0
        ? t('panel.reasoningRunning')
        : reasoningTime.length > 0 ? t('panel.reasoningDone', { duration: reasoningTime }) : t('panel.reasoning')
      const reasoningPanelId = `dsh-chat-reasoning-${String(message.id).replace(/[^A-Za-z0-9_-]/g, '-')}`
      const sourceSummary = []
      if (rounds > 0) sourceSummary.push(t('panel.searchSummaryRounds', { rounds }))
      if (reads.length > 0) sourceSummary.push(t('panel.searchSummaryReads', { count: reads.length }))
      const bodyNodes = useMemo(
        () => (isUser || rich ? null : renderMarkdown(message.text, t, message.sources)),
        [isUser, rich, message.text, t, message.sources],
      )
      const attachments = message.attachments ?? []

      useEffect(() => {
        if (!editing) return undefined
        const element = editRef.current
        if (element !== null) {
          element.focus()
          element.setSelectionRange(element.value.length, element.value.length)
        }
        return undefined
      }, [editing])

      // Fold thinking and sources back up when the reply finishes, unless the
      // reader deliberately opened them.
      const focusIsInside = element => element !== null
        && typeof document !== 'undefined'
        && typeof element.contains === 'function'
        && element.contains(document.activeElement)

      useEffect(() => {
        if (wasStreaming.current && streaming !== true) {
          if (!reasoningPinned.current) setShowReasoning(false)
          if (sourcesAutoOpened.current && !sourcesPinned.current && !focusIsInside(sourcesRef.current)) {
            setShowSources(false)
          }
        }
        wasStreaming.current = streaming === true
      }, [streaming])

      // The answer starting is the moment thinking stops being the main event.
      useEffect(() => {
        if (streaming !== true || message.text.length === 0 || answerStarted.current) return
        answerStarted.current = true
        if (!reasoningPinned.current) setShowReasoning(false)
        if (sourcesAutoOpened.current && !sourcesPinned.current && !focusIsInside(sourcesRef.current)) {
          sourcesAutoOpened.current = false
          setShowSources(false)
        }
      }, [streaming, message.text])

      // A small first batch can open by itself without pushing the answer away;
      // a long list stays folded until the reader asks for it.
      useEffect(() => {
        if (sources.length === 0) return
        if (sawSources.current) return
        sawSources.current = true
        if (streaming === true && !answerStarted.current && sources.length <= 3 && !sourcesPinned.current) {
          sourcesAutoOpened.current = true
          setShowSources(true)
        }
      }, [sources.length, streaming])

      const startEdit = () => {
        setDraft(message.text)
        setEditing(true)
      }

      const commitEdit = () => {
        const value = draft.trim()
        if (value.length === 0) return
        setEditing(false)
        onEdit(message, value)
        focusRow()
      }

      // The editor replaces the row's own controls while it is open, so closing
      // it has to hand the keyboard back: to the row after a resend (its Edit
      // button is gone until the new reply is done), to Edit after a cancel.
      const focusRow = () => { requestFrame(() => rowRef.current?.focus({ preventScroll: true })) }
      const focusEdit = () => {
        requestFrame(() => (editButtonRef.current ?? rowRef.current)?.focus({ preventScroll: true }))
      }

      const copy = () => {
        void onCopy(message).then(ok => {
          if (!ok) return
          setCopied(true)
          setTimeout(() => setCopied(false), 1200)
        })
      }

      const versionTotal = Number.isFinite(versions) && versions > 1 ? versions : 1
      const versionIndex = versionTotal > 1 && Number.isFinite(version)
        ? Math.max(0, Math.min(versionTotal - 1, version))
        : 0

      /**
       * Web-chat style version switcher under an edited question or a regenerated
       * reply: one arrow each way and the position of the shown version. It stays
       * visible (not hover-only) because it is the only way back to the earlier
       * question/reply.
       */
      const renderVersions = () => {
        if (versionTotal < 2 || editing) return null
        const disabled = canSwitch === false || streaming === true
        const step = target => () => {
          if (target < 0 || target >= versionTotal || target === versionIndex) return
          onSwitchVersion(message, target)
        }
        const arrow = (direction, target, off) => h('button', {
          type: 'button',
          className: 'dsh-chat-icon-btn dsh-chat-version-btn',
          disabled: disabled || off,
          'aria-label': direction === 'previous' ? t('panel.prevVersion') : t('panel.nextVersion'),
          title: direction === 'previous' ? t('panel.prevVersion') : t('panel.nextVersion'),
          onClick: step(target),
        }, h(VersionGlyph, { direction }))
        return h('div', {
          className: 'dsh-chat-versions',
          role: 'group',
          'aria-label': t('panel.versions', { index: versionIndex + 1, total: versionTotal }),
        },
        arrow('previous', versionIndex - 1, versionIndex === 0),
        h('span', {
          className: 'dsh-chat-versions-count',
          role: 'status',
          'aria-live': 'polite',
          title: t('panel.versions', { index: versionIndex + 1, total: versionTotal }),
        }, `${versionIndex + 1}/${versionTotal}`),
        arrow('next', versionIndex + 1, versionIndex === versionTotal - 1))
      }

      // Expanding a folded block grows the transcript; keep the revealed part in view.
      const reveal = element => {
        requestFrame(() => element?.scrollIntoView({ block: 'nearest' }))
      }

      const toggleReasoning = () => {
        const next = !showReasoning
        reasoningPinned.current = true
        setShowReasoning(next)
        if (next) reveal(reasoningRef.current)
      }

      const toggleSources = () => {
        const next = !showSources
        sourcesPinned.current = true
        sourcesAutoOpened.current = false
        setShowSources(next)
        if (next) reveal(sourcesRef.current)
      }

      const action = (label, glyph, onClick, ref) => h('button', {
        ref,
        type: 'button',
        className: 'dsh-chat-icon-btn',
        title: label,
        'aria-label': label,
        onClick,
      }, glyph)

      const searchStatus = message.searchStatus
      const searchStatusChips = searchStatus !== null && typeof searchStatus === 'object'
        && (searchStatus.kind === 'round' || searchStatus.kind === 'reused')
        && Array.isArray(searchStatus.queries)
        ? searchStatus.queries.slice(0, 4)
        : []

      const renderSearchStatus = () => {
        const active = searchStatus !== undefined && searchStatus !== null
        const tone = !active
          ? undefined
          : searchStatus.kind === 'error' ? 'error' : searchStatus.kind === 'found' ? 'done' : undefined
        // The live region stays mounted for the whole reply: a region created
        // together with its first message is usually not announced.
        return h('div', {
          className: 'dsh-chat-search-status',
          role: 'status',
          'aria-live': 'polite',
          'aria-atomic': 'true',
          'data-tone': tone,
          'data-empty': active ? undefined : '',
        },
        active
          ? [
            h('span', { key: 'dot', className: 'dsh-chat-search-dot', 'aria-hidden': true }),
            h('span', { key: 'text', className: 'dsh-chat-search-text' }, searchStatusText(t, searchStatus)),
            searchStatusChips.length === 0
              ? null
              : h('span', { key: 'chips', className: 'dsh-chat-search-chips' },
                searchStatusChips.map((query, index) => h('span', {
                  key: `sq-${index}`,
                  className: 'dsh-chat-search-chip',
                  title: query,
                }, query))),
          ]
          : null)
      }

      const renderReasoning = () => {
        if (reasoning.length === 0) return null
        return h('div', {
          className: 'dsh-chat-reasoning',
          ref: reasoningRef,
          'data-running': reasoningActive ? '' : undefined,
          'data-open': showReasoning ? '' : undefined,
        },
        h('button', {
          type: 'button',
          className: 'dsh-chat-disclosure dsh-chat-reasoning-toggle',
          'aria-expanded': showReasoning,
          ...(showReasoning ? { 'aria-controls': reasoningPanelId } : {}),
          'aria-label': showReasoning ? t('panel.reasoningHide') : t('panel.reasoningShow'),
          title: reasoningSummaryText,
          onClick: toggleReasoning,
        },
        h(ThinkGlyph),
        h('span', { className: 'dsh-chat-reasoning-title' }, reasoningTitle),
        reasoningSummaryText.length === 0 || showReasoning
          ? null
          : h('span', {
            className: 'dsh-chat-reasoning-summary',
            'data-streaming': reasoningActive ? '' : undefined,
          }, h('span', { className: 'dsh-chat-reasoning-summary-text' }, reasoningSummaryText)),
        h(DisclosureGlyph, { open: showReasoning })),
        showReasoning
          ? h('div', { className: 'dsh-chat-reasoning-body', id: reasoningPanelId }, reasoning)
          : null)
      }

      const renderSources = () => {
        if (sources.length === 0) return null
        const queries = message.searchQueries ?? []
        return h('div', {
          className: 'dsh-chat-sources',
          ref: sourcesRef,
          'data-streaming': streaming === true ? '' : undefined,
        },
        h('button', {
          type: 'button',
          className: 'dsh-chat-disclosure dsh-chat-sources-toggle',
          'aria-expanded': showSources,
          onClick: toggleSources,
        },
        h(GlobeGlyph),
        h('span', { className: 'dsh-chat-sources-title' }, t('panel.sources', { count: sources.length })),
        cited.size > 0
          ? h('span', { className: 'dsh-chat-sources-cited' }, t('panel.sourcesCited', { count: cited.size }))
          : null,
        sourceSummary.length === 0
          ? null
          : h('span', {
            className: 'dsh-chat-sources-meta',
            title: sourceSummary.join(' · '),
          }, sourceSummary.join(' · ')),
        h(DisclosureGlyph, { open: showSources })),
        showSources && queries.length > 0
          ? h('div', { className: 'dsh-chat-source-queries' },
            h('span', { className: 'dsh-chat-source-queries-label' }, t('panel.searchQueries')),
            h('span', { className: 'dsh-chat-source-queries-list' },
              queries.map((query, index) => h('span', {
                key: `q-${index}`,
                className: 'dsh-chat-chip dsh-chat-chip-query',
                title: query,
              }, query))))
          : null,
        showSources
          ? h('ol', { className: 'dsh-chat-source-list' }, sources.map((source, index) => {
            const number = source.index || index + 1
            const host = hostOfUrl(source.url)
            const published = publishedLabel(source.publishedAt)
            const used = cited.has(number)
            return h('li', {
              key: `${source.url}-${index}`,
              className: 'dsh-chat-source-item',
              'data-cited': used ? '' : undefined,
            },
            h('span', { className: 'dsh-chat-source-index' }, String(number)),
            h('a', {
              className: 'dsh-chat-source-link',
              href: source.url,
              target: '_blank',
              rel: 'noreferrer noopener',
              title: source.url,
            }, source.title),
            h('span', { className: 'dsh-chat-source-meta' },
              host.length === 0 ? null : h('span', { className: 'dsh-chat-source-host' }, host),
              published.length === 0 ? null : h('span', { className: 'dsh-chat-source-date' }, published),
              used ? h('span', { className: 'dsh-chat-source-badge' }, t('panel.cited')) : null),
            source.snippet.length === 0
              ? null
              : h('span', { className: 'dsh-chat-source-snippet' }, source.snippet))
          }))
          : null)
      }

      return h('article', {
        ref: rowRef,
        className: isUser ? 'dsh-chat-msg dsh-chat-msg-user' : 'dsh-chat-msg dsh-chat-msg-assistant',
        // A keyboard stop of its own, so Tab reaches the row's actions without
        // walking through a run of invisible buttons.
        tabIndex: 0,
        'aria-label': isUser ? t('panel.you') : t('panel.assistantName'),
        'data-streaming': streaming === true ? '' : undefined,
        // An edited question keeps its switcher visible, so its actions row is
        // not hover-only.
        'data-versioned': versionTotal > 1 ? '' : undefined,
        // The rail anchors on the user message that opens each turn.
        'data-chat-turn': turn === undefined ? undefined : String(turn),
      },
      isUser ? null : h('div', { className: 'dsh-chat-avatar', 'aria-hidden': true },
        h(DeepSeekMark, { size: 15 })),
      h('div', { className: 'dsh-chat-msg-main' },
        isUser
          ? (editing
            ? h('div', { className: 'dsh-chat-editor' },
              h('textarea', {
                ref: editRef,
                className: 'dsh-chat-editor-input',
                value: draft,
                rows: Math.min(12, Math.max(2, draft.split('\n').length)),
                'aria-label': t('panel.edit'),
                onChange: event => setDraft(event.target.value),
                onKeyDown: event => {
                  if (event.key === 'Escape') {
                    event.stopPropagation()
                    event.preventDefault()
                    setEditing(false)
                    focusEdit()
                    return
                  }
                  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                    event.preventDefault()
                    commitEdit()
                  }
                },
              }),
              h('div', { className: 'dsh-chat-editor-actions' },
                h('span', { className: 'dsh-chat-editor-hint' }, t('panel.editHint')),
                h('button', {
                  type: 'button',
                  className: 'dsh-chat-editor-ghost',
                  onClick: () => setEditing(false),
                }, t('panel.editCancel')),
                h('button', {
                  type: 'button',
                  className: 'dsh-chat-editor-save',
                  disabled: draft.trim().length === 0,
                  onClick: commitEdit,
                }, t('panel.editSave'))))
            : h('div', { className: 'dsh-chat-bubble' },
              message.text,
              attachments.length === 0
                ? null
                : h('div', { className: 'dsh-chat-bubble-files' },
                  attachments.map((attachment, index) => h('span', {
                    key: `${attachment.name}-${index}`,
                    className: 'dsh-chat-chip dsh-chat-chip-static',
                    title: attachment.name,
                  }, attachment.name)))))
          : h('div', { className: 'dsh-chat-answer' },
            renderSearchStatus(),
            renderReasoning(),
            rich
              ? h(RichAnswer, {
                t,
                message,
                streaming: streaming === true,
                onAction: onRichAction,
                onRetryPlain,
              })
              : bodyNodes,
            streaming && message.text.length === 0 && reasoning.length === 0 && searchStatus === undefined
              ? h('span', { className: 'dsh-chat-typing' }, t('panel.thinking'))
              : null,
            renderSources(),
            message.leakedToolCall === true
              ? h('div', { className: 'dsh-chat-leaked-tool' },
                h('span', { className: 'dsh-chat-leaked-text' }, t('panel.leakedToolCall')),
                isLast && !streaming
                  ? h('button', {
                    type: 'button',
                    className: 'dsh-chat-leaked-retry',
                    onClick: () => onRegenerate(),
                  }, t('panel.retry'))
                  : null)
              : null,
            message.webSearchFailed === true
              ? h('div', { className: 'dsh-chat-notice dsh-chat-notice-inline' },
                typeof message.searchError === 'string' && message.searchError.length > 0
                  ? t('panel.searchFailedDetail', { message: message.searchError })
                  : t('panel.searchFailed'))
              : null,
            message.error !== undefined
              ? h('div', { className: 'dsh-chat-error' },
                t('panel.failed', { message: message.error === 'no-model' ? t('panel.modelEmpty') : message.error }),
                isLast
                  ? h('button', { type: 'button', className: 'dsh-chat-error-retry', onClick: () => onRegenerate() }, t('panel.retry'))
                  : null)
              : null,
            message.stopReason === 'aborted' ? h('div', { className: 'dsh-chat-stopped' }, t('panel.stopped')) : null),
        h('div', { className: 'dsh-chat-msg-actions' },
          isUser
            ? h(React.Fragment, null,
              renderVersions(),
              canEdit && !editing ? action(t('panel.edit'), h(EditGlyph), startEdit, editButtonRef) : null)
            : h(React.Fragment, null,
              renderVersions(),
              message.text.length === 0 ? null : action(
                copied ? t('panel.copied') : t('panel.copy'),
                copied ? h(CheckGlyph) : h(CopyGlyph),
                copy,
              ),
              streaming || !isLast ? null : action(t('panel.regenerate'), h(RegenerateGlyph), () => onRegenerate())))))
    })

    /* ------------------------------------------------------------------ *
     * Turn rail
     * ------------------------------------------------------------------ */

    /**
     * Left-side turn rail, modelled on the DSH conversation view's own rail:
     * one 10px-pitch tick per user turn, the turn in view widened and inked,
     * a hover/focus preview carrying the question, and a click that scrolls
     * the transcript to that turn. Navigation only — it never edits anything.
     *
     * The rail is an overlay in a reserved gutter on the left of the
     * transcript: the scroll area and composer gain that gutter whenever the
     * rail is present, so the ladder is the only part that takes pointer events
     * and the ticks never cover the reading column. It exists from the second
     * turn on at every width.
     */
    const TurnRail = React.memo(function TurnRail({ t, turns, scrollerRef, onJumpStart, settlingRef }) {
      const railRef = useRef(null)
      const frameRef = useRef(null)
      const marksRef = useRef({})
      const pointerInside = useRef(false)
      const previewId = typeof React.useId === 'function' ? React.useId() : 'dsh-chat-turn-preview'
      const [active, setActive] = useState(1)
      const [focused, setFocused] = useState(null)
      const [preview, setPreview] = useState(null)
      const [previewTop, setPreviewTop] = useState(0)
      const [fades, setFades] = useState({ top: false, bottom: false })

      const markOf = turn => marksRef.current[turn]

      /**
       * Read the turn whose question is at the top of the scrollport. Element
       * positions are measured fresh instead of cached, so an expanded
       * reasoning block or source list cannot leave the rail on a stale turn.
       */
      const syncActive = useCallback(() => {
        const scroller = scrollerRef.current
        if (scroller === null || turns.length === 0) return
        const edge = scroller.getBoundingClientRect().top + 24
        let next = turns[0].turn
        // The questions are in document order, so their tops never decrease:
        // the last one at or above the edge can be found by bisection, which
        // keeps a long conversation from measuring every turn on every frame
        // of a streaming reply.
        const elements = scroller.querySelectorAll('[data-chat-turn]')
        const count = elements.length
        if (count > 0) {
          let low = 0
          let high = count - 1
          let found = 0
          while (low <= high) {
            const middle = (low + high) >> 1
            if (elements[middle].getBoundingClientRect().top <= edge) {
              found = middle
              low = middle + 1
            } else {
              high = middle - 1
            }
          }
          const turn = Number(elements[found].getAttribute('data-chat-turn'))
          if (Number.isFinite(turn) && turn > 0) next = turn
        }
        // A short final exchange can end with its question still below the top:
        // at the very bottom the newest turn is what the reader is looking at.
        // A transcript that cannot scroll keeps the top-edge answer instead;
        // otherwise every short conversation would always report its last turn.
        if (scroller.scrollHeight > scroller.clientHeight + 2
          && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 2) {
          next = turns[turns.length - 1].turn
        }
        setActive(current => (current === next ? current : next))
      }, [scrollerRef, turns])

      // Follow the transcript, one frame per burst of scrolls. While the
      // container width is changing, its scroll events are echoes of the
      // bottom anchor or scroll anchoring; measuring every turn against them
      // forced the whole transcript to lay out inside script on each frame.
      // So scroll events wait for the ResizeObserver's settle timer, and the
      // geometry pass runs once when the width has settled.
      useEffect(() => {
        const scroller = scrollerRef.current
        if (scroller === null) return undefined
        let frame = null
        // Non-null while the container width is changing. Scroll echoes and
        // browser scroll anchoring fire during that window; none of them need
        // a geometry pass until the size has settled.
        let settleTimer = null
        const schedule = () => {
          if (frame !== null) return
          const run = () => {
            if (settlingRef?.current === true) {
              // The page width is still animating: re-check next frame without
              // touching layout until the resize settle timer clears the flag.
              frame = requestFrame(run)
              return
            }
            frame = null
            syncActive()
          }
          frame = requestFrame(run)
        }
        const onScroll = () => {
          if (settleTimer !== null) return
          schedule()
        }
        const onResize = () => {
          clearTimeout(settleTimer)
          settleTimer = setTimeout(() => {
            settleTimer = null
            schedule()
          }, 160)
        }
        // Let the first paint lay the transcript out before measuring it. On
        // entry the host's width animation starts in the same tick, so the
        // ResizeObserver below takes over and the geometry pass waits for the
        // settle timer instead of forcing 56-message layout inside mount.
        settleTimer = setTimeout(() => {
          settleTimer = null
          schedule()
        }, 50)
        scroller.addEventListener('scroll', onScroll, { passive: true })
        let observer = null
        if (typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(onResize)
          observer.observe(scroller)
        }
        return () => {
          scroller.removeEventListener('scroll', onScroll)
          observer?.disconnect()
          cancelFrame(frame)
          clearTimeout(settleTimer)
        }
      }, [scrollerRef, syncActive, settlingRef])

      // Fade the ends of the rail only while its own ladder overflows.
      const syncFades = useCallback(() => {
        const frame = frameRef.current
        if (frame === null) return
        const top = frame.scrollTop > 1
        const bottom = frame.scrollTop + frame.clientHeight < frame.scrollHeight - 1
        setFades(current => (current.top === top && current.bottom === bottom ? current : { top, bottom }))
      }, [])

      useEffect(() => { syncFades() }, [turns.length, syncFades])

      // Keep the active tick near the middle of the ladder, unless the pointer
      // is working the rail — moving ticks under the hand would defeat hover.
      useEffect(() => {
        const frame = frameRef.current
        const mark = markOf(active)
        if (frame === null || mark === undefined || pointerInside.current) return
        if (frame.scrollHeight <= frame.clientHeight + 1) return
        const target = mark.offsetTop + mark.offsetHeight / 2 - frame.clientHeight / 2
        frame.scrollTo({ top: Math.max(0, target), behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
      }, [active, turns.length])

      // Another conversation (or an edited question) invalidates the preview.
      useEffect(() => {
        setFocused(null)
        setPreview(null)
      }, [turns])

      const showPreview = useCallback(turn => {
        const rail = railRef.current
        const mark = markOf(turn)
        if (rail === null || mark === undefined) return
        const railRect = rail.getBoundingClientRect()
        const markRect = mark.getBoundingClientRect()
        const center = markRect.top + markRect.height / 2 - railRect.top
        const limit = Math.max(56, rail.clientHeight - 56)
        setPreviewTop(Math.min(Math.max(center, 56), limit))
        setPreview(turn)
      }, [])

      // The ladder may scroll under a focused tick (auto-centering, or the
      // reader's own wheel); the open preview rides the tick it describes.
      const onFrameScroll = () => {
        syncFades()
        if (preview !== null) showPreview(preview)
      }

      const jump = useCallback(turn => {
        const scroller = scrollerRef.current
        if (scroller === null) return
        const element = scroller.querySelector(`[data-chat-turn="${turn}"]`)
        if (element === null) return
        onJumpStart()
        const top = element.getBoundingClientRect().top - scroller.getBoundingClientRect().top
          + scroller.scrollTop - 12
        scroller.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
      }, [onJumpStart, scrollerRef])

      const focusMark = useCallback(turn => {
        const mark = markOf(turn)
        if (mark !== undefined && typeof mark.focus === 'function') mark.focus()
      }, [])

      /**
       * Arrow keys scrub the rail and move the transcript with it; only the
       * active (or just-focused) tick is a tab stop, so a long conversation
       * does not turn Tab into a walk down every turn.
       */
      const onKeyDown = event => {
        if (event.key === 'Escape') {
          if (preview === null) return
          event.preventDefault()
          event.stopPropagation()
          setPreview(null)
          return
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp'
          && event.key !== 'Home' && event.key !== 'End') return
        event.preventDefault()
        const first = turns[0].turn
        const last = turns[turns.length - 1].turn
        const current = focused ?? active
        const next = event.key === 'Home' ? first
          : event.key === 'End' ? last
            : event.key === 'ArrowDown' ? Math.min(last, current + 1) : Math.max(first, current - 1)
        if (next === current) return
        setFocused(next)
        showPreview(next)
        focusMark(next)
        jump(next)
      }

      const previewTurn = preview === null ? undefined : turns[preview - 1]
      const fade = fades.top && fades.bottom ? 'both' : fades.top ? 'top' : fades.bottom ? 'bottom' : undefined
      const tabbable = focused ?? active

      return h('nav', {
        className: 'dsh-chat-turns',
        ref: railRef,
        'aria-label': t('panel.turns'),
        'aria-keyshortcuts': 'ArrowUp ArrowDown Home End',
        onBlur: event => {
          if (event.currentTarget.contains(event.relatedTarget)) return
          setFocused(null)
          setPreview(null)
        },
        onKeyDown,
      },
      h('div', {
        className: 'dsh-chat-turns-frame',
        ref: frameRef,
        'data-fade': fade,
        onScroll: onFrameScroll,
        onPointerEnter: () => { pointerInside.current = true },
        onPointerLeave: event => {
          pointerInside.current = false
          // Keyboard focus keeps its preview; a pointer click's focus does not.
          // Without this check a click leaves the card pinned over the text
          // until something else takes focus.
          const active = typeof document === 'undefined' ? null : document.activeElement
          if (active !== null && typeof active.matches === 'function'
            && active.matches(':focus-visible') && event.currentTarget.contains(active)) return
          setPreview(null)
        },
      },
      h('div', { className: 'dsh-chat-turns-marks' }, turns.map(turn => h('button', {
        key: turn.id,
        ref: element => { marksRef.current[turn.turn] = element },
        type: 'button',
        className: 'dsh-chat-turn',
        'data-turn': turn.turn,
        'data-active': active === turn.turn ? '' : undefined,
        'data-preview': preview === turn.turn ? '' : undefined,
        tabIndex: tabbable === turn.turn ? 0 : -1,
        'aria-current': active === turn.turn ? 'true' : undefined,
        'aria-label': t('panel.turnJump', { turn: turn.turn }),
        'aria-describedby': preview === turn.turn ? previewId : undefined,
        onPointerEnter: () => { showPreview(turn.turn) },
        onFocus: () => {
          setFocused(turn.turn)
          showPreview(turn.turn)
        },
        onClick: () => { jump(turn.turn) },
      })))),
      previewTurn === undefined
        ? null
        : h('div', {
          className: 'dsh-chat-turn-preview',
          id: previewId,
          role: 'tooltip',
          style: { '--dsh-chat-preview-y': `${previewTop}px` },
        },
        h('span', { className: 'dsh-chat-turn-preview-index' }, t('panel.turn', { turn: previewTurn.turn })),
        h('span', { className: 'dsh-chat-turn-preview-prompt' }, previewTurn.prompt)))
    })

    /* ------------------------------------------------------------------ *
     * Submission
     * ------------------------------------------------------------------ */

    /** Does this text look like something that was never text to begin with? */
    function looksBinary(content) {
      const sample = content.slice(0, 4096)
      let odd = 0
      for (let index = 0; index < sample.length; index += 1) {
        const code = sample.charCodeAt(index)
        if (code === 0) return true
        // Control characters other than tab, newline and carriage return, and
        // the replacement character an undecodable byte leaves behind.
        if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 0xfffd) odd += 1
      }
      return odd > sample.length * 0.02
    }

    /**
     * Read the chosen files as text attachments. Nothing is dropped in silence:
     * every file that is skipped, empty, unreadable or cut leaves one line.
     * @param files - `File` objects.
     * @param current - attachments already waiting in the composer.
     * @param t - translator.
     * @returns `{ attachments, notices }`, resolved when every file is read.
     */
    function readAttachments(files, current, t) {
      const accepted = current.slice()
      const notices = []
      const tasks = []
      // A slot is reserved per file up front, so files that finish reading
      // first cannot take the place of later ones.
      let slots = MAX_ATTACH_FILES - accepted.length
      for (const file of files) {
        if (slots <= 0) { notices.push(t('panel.attachTooMany')); break }
        slots -= 1
        tasks.push(new Promise(resolve => {
          if (file.size > MAX_ATTACH_BYTES) {
            notices.push(t('panel.attachTooBig', { name: file.name }))
            resolve()
            return
          }
          file.text().then(content => {
            if (typeof content !== 'string' || content.length === 0) {
              notices.push(t('panel.attachEmpty', { name: file.name }))
              resolve()
              return
            }
            if (looksBinary(content)) {
              notices.push(t('panel.attachNotText', { name: file.name }))
              resolve()
              return
            }
            const truncated = content.length > MAX_ATTACH_CHARS
            accepted.push({
              name: file.name,
              content: truncated ? content.slice(0, MAX_ATTACH_CHARS) : content,
              ...(truncated ? { truncated: true } : {}),
            })
            if (truncated) {
              notices.push(t('panel.attachTruncated', { name: file.name, limit: formatCount(MAX_ATTACH_CHARS) }))
            }
            resolve()
          }, () => {
            notices.push(t('panel.attachFailed', { name: file.name }))
            resolve()
          })
        }))
      }
      return Promise.all(tasks).then(() => ({ attachments: accepted, notices }))
    }

    async function submit(conversationId, value, selection, rerender) {
      const conversation = store.data.conversations.find(entry => entry.id === conversationId)
      if (conversation === undefined || liveRuns.has(conversationId)) return
      const attachments = conversation.pendingAttachments ?? []
      conversation.pendingAttachments = []
      const webSearch = conversation.webSearch === true
      setDraft(conversation, '')
      conversation.provider = selection.provider
      conversation.model = selection.model
      // Record the level this turn actually used, so the conversation keeps it.
      if (selection.reasoningEffort === undefined) delete conversation.reasoningEffort
      else conversation.reasoningEffort = selection.reasoningEffort
      if (conversation.title.length === 0) conversation.title = ''
      conversation.messages.push({
        id: newId('user'),
        role: 'user',
        text: value,
        ...(attachments.length === 0 ? {} : { attachments }),
        ...(webSearch ? { webSearch: true } : {}),
        createdAt: Date.now(),
      })
      conversation.updatedAt = Date.now()
      store.emit()
      store.saveSoon()
      await runCompletion(conversationId, selection, rerender)
      await generateTitle(conversationId, selection)
    }

    /** Conversations with a title request in flight. */
    const titleRuns = new Set()

    /**
     * Ask the model to name the conversation, replacing the provisional title
     * derived from the first message. At most two attempts per conversation, so a
     * transient failure gets one more chance later.
     * @param conversationId - conversation to name.
     * @param selection - provider and model used for the summary.
     */
    async function generateTitle(conversationId, selection) {
      const conversation = store.data.conversations.find(entry => entry.id === conversationId)
      if (conversation === undefined || conversation.titleGenerated === true) return
      if (titleRuns.has(conversationId)) return
      if ((Number(conversation.titleAttempts) || 0) >= 2) return
      if (selection.provider === '' || selection.model === '') return
      const user = conversation.messages.find(message => message.role === 'user' && message.text.length > 0)
      const assistant = conversation.messages.find(message => message.role === 'assistant' && message.text.length > 0)
      if (user === undefined || assistant === undefined) return
      conversation.titleAttempts = (Number(conversation.titleAttempts) || 0) + 1
      titleRuns.add(conversationId)
      let recorded = false
      try {
        const response = await fetch(apiUrl('api/dsh-chat.title'), {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            provider: selection.provider,
            model: selection.model,
            system: '你是对话标题生成器。用一句名词短语概括这段对话在讨论什么主题，与用户语言一致。'
              + '不要照抄用户原话，不要用引号，不要句末标点，最多 14 个字或 8 个词。只输出标题本身。',
            prompt: `用户：${user.text.slice(0, 1200)}\n\n助手：${readableReply(assistant).slice(0, 1200)}\n\n标题：`,
          }),
        })
        let body
        try {
          body = await response.json()
        } catch {
          body = undefined
        }
        // A failed title request still spent a model call when the provider
        // reported usage; keep it in the conversation's consumption ledger.
        if (body?.usage !== undefined) {
          recorded = recordUsage(conversation, newId('bill'), {
            kind: 'title',
            provider: selection.provider,
            model: selection.model,
            calls: 1,
            at: Date.now(),
            usage: body.usage,
          })
        }
        if (!response.ok) {
          throw new Error(typeof body?.error === 'string'
            ? body.error
            : `title request failed with ${response.status}`)
        }
        if (typeof body?.title !== 'string' || body.title.length === 0) throw new Error('empty title')
        conversation.title = body.title.slice(0, 40)
        conversation.titleGenerated = true
        conversation.updatedAt = Date.now()
        store.emit()
        store.saveSoon()
      } catch (error) {
        reportDiag('title-failed', error instanceof Error ? error.message : String(error))
        if (recorded) {
          conversation.updatedAt = Date.now()
          store.emit()
          store.saveSoon()
        }
      } finally {
        titleRuns.delete(conversationId)
      }
    }

    /**
     * Zero-based version the transcript currently shows for a user message.
     * A message that was never edited has exactly one version.
     * @param message - user message.
     * @returns the active version index.
     */
    function versionIndexOf(message) {
      if (!Array.isArray(message.variants) || message.variants.length === 0) return 0
      const stored = Math.trunc(Number(message.variant))
      if (!Number.isFinite(stored)) return message.variants.length - 1
      return Math.max(0, Math.min(message.variants.length - 1, stored))
    }

    /**
     * How many versions one user turn has. Only an edited turn has more than one.
     * @param message - user message.
     * @returns the version count (at least 1).
     */
    function versionCountOf(message) {
      return Array.isArray(message.variants) && message.variants.length > 0 ? message.variants.length : 1
    }

    /**
     * Copy the live state of a user turn into its active version record: the
     * question as it reads now, and every message after it. Called right before
     * the transcript switches to another version, so the one being left keeps
     * its question *and* its replies.
     * @param message - user message whose active version is being left.
     * @param tail - messages that followed it, already detached from the thread.
     */
    function captureVersion(message, tail) {
      const variants = Array.isArray(message.variants) ? message.variants : []
      const active = variants[versionIndexOf(message)]
      if (active === undefined) return
      active.text = message.text
      if (Array.isArray(message.attachments) && message.attachments.length > 0) {
        active.attachments = message.attachments
      } else {
        delete active.attachments
      }
      if (tail.length > 0) active.tail = tail
      else delete active.tail
    }

    /**
     * Content fields one reply version owns. Switching a reply replaces exactly
     * these, so the message node (`id`, `role`, `variants`) stays put and React
     * keeps the same row.
     */
    const REPLY_FIELDS = [
      'text', 'reasoning', 'reasoningMs', 'sources', 'searchQueries', 'searchReads',
      'searchRounds', 'usage', 'error', 'searchError', 'webSearchFailed', 'stopReason',
      'webSearch', 'format', 'richLibrary', 'leakedToolCall', 'provider', 'model',
    ]

    /**
     * Snapshot the live reply so it can be restored later as a version.
     * @param message - assistant message to snapshot.
     * @returns a version record carrying that answer's content.
     */
    function replySnapshot(message) {
      const snapshot = {
        id: newId('version'),
        text: text(message.text),
        createdAt: Number.isFinite(message.createdAt) ? message.createdAt : Date.now(),
      }
      if (typeof message.provider === 'string') snapshot.provider = message.provider
      if (typeof message.model === 'string') snapshot.model = message.model
      if (typeof message.reasoning === 'string' && message.reasoning.length > 0) {
        snapshot.reasoning = message.reasoning
      }
      if (Number.isFinite(message.reasoningMs) && message.reasoningMs > 0) {
        snapshot.reasoningMs = Math.round(message.reasoningMs)
      }
      if (Array.isArray(message.sources) && message.sources.length > 0) snapshot.sources = message.sources
      if (Array.isArray(message.searchQueries) && message.searchQueries.length > 0) {
        snapshot.searchQueries = message.searchQueries
      }
      if (Array.isArray(message.searchReads) && message.searchReads.length > 0) {
        snapshot.searchReads = message.searchReads
      }
      if (Number.isFinite(message.searchRounds) && message.searchRounds > 0) {
        snapshot.searchRounds = Math.trunc(message.searchRounds)
      }
      if (message.usage !== null && typeof message.usage === 'object') snapshot.usage = message.usage
      if (typeof message.error === 'string') snapshot.error = message.error
      if (typeof message.searchError === 'string') snapshot.searchError = message.searchError
      if (message.webSearchFailed === true) snapshot.webSearchFailed = true
      if (message.stopReason === 'aborted') snapshot.stopReason = 'aborted'
      if (message.webSearch === true) snapshot.webSearch = true
      if (message.format === 'openui') snapshot.format = 'openui'
      if (message.richLibrary === 'chat') snapshot.richLibrary = 'chat'
      if (message.leakedToolCall === true) snapshot.leakedToolCall = true
      return snapshot
    }

    /**
     * Show one stored reply version by replacing the live reply's content.
     * @param message - assistant message on screen.
     * @param snapshot - version record to show.
     */
    function applyReply(message, snapshot) {
      for (const key of REPLY_FIELDS) {
        if (snapshot[key] === undefined) delete message[key]
        else message[key] = snapshot[key]
      }
      message.text = text(snapshot.text)
      delete message.searchStatus
      delete message.reasoningActive
      message.createdAt = Number.isFinite(snapshot.createdAt) ? snapshot.createdAt : Date.now()
    }

    /**
     * Clear a reply back to what a fresh generation starts from, keeping the node
     * identity (and its stored versions) intact.
     * @param message - assistant message to reuse for the next answer.
     */
    function resetReply(message) {
      for (const key of REPLY_FIELDS) delete message[key]
      delete message.searchStatus
      delete message.reasoningActive
      message.role = 'assistant'
      message.text = ''
      message.reasoning = ''
      message.createdAt = Date.now()
    }

    /**
     * Rewrite one sent user message and re-run the conversation from that point.
     * The version being replaced is kept rather than dropped: its question and
     * the whole thread after it become a stored version, so the reader can
     * switch back to the old question and its reply. Editing the opening message
     * also resets the model-generated title.
     * @param conversationId - conversation being edited.
     * @param messageId - user message to replace.
     * @param value - replacement text.
     * @param effort - validated reasoning effort for this conversation.
     */
    async function editMessage(conversationId, messageId, value, effort) {
      const conversation = store.data.conversations.find(entry => entry.id === conversationId)
      if (conversation === undefined || liveRuns.has(conversationId)) return
      const index = conversation.messages.findIndex(message => message.id === messageId)
      if (index === -1) return
      const target = conversation.messages[index]
      if (target.role !== 'user') return
      const trimmed = value.trim()
      if (trimmed.length === 0) return

      const wasFirstUser = conversation.messages.findIndex(message => message.role === 'user') === index
      const tail = conversation.messages.splice(index + 1)
      const variants = Array.isArray(target.variants) ? target.variants : []
      if (variants.length === 0) {
        // The first edit makes the original question version 1, with the replies
        // that were already there.
        variants.push({
          id: newId('version'),
          text: target.text,
          ...(Array.isArray(target.attachments) && target.attachments.length > 0
            ? { attachments: target.attachments }
            : {}),
          ...(Number.isFinite(target.createdAt) ? { createdAt: target.createdAt } : {}),
          ...(tail.length === 0 ? {} : { tail }),
        })
        target.variants = variants
      } else {
        target.variants = variants
        captureVersion(target, tail)
      }
      // The edited text becomes the newest version; its own reply is generated
      // below, so it starts with an empty tail.
      variants.push({
        id: newId('version'),
        text: trimmed,
        ...(Array.isArray(target.attachments) && target.attachments.length > 0
          ? { attachments: target.attachments }
          : {}),
        createdAt: Date.now(),
      })
      target.text = trimmed
      target.variant = variants.length - 1
      if (wasFirstUser) {
        conversation.title = ''
        conversation.titleGenerated = false
        conversation.titleAttempts = 0
      }
      conversation.updatedAt = Date.now()
      store.emit()
      store.saveSoon()

      const selection = {
        provider: conversation.provider || store.data.selection?.provider,
        model: conversation.model || store.data.selection?.model,
        ...(effort === undefined ? {} : { reasoningEffort: effort }),
      }
      await runCompletion(conversationId, selection, () => {})
      if (wasFirstUser) await generateTitle(conversationId, selection)
    }

    /**
     * Show another version of an edited question. The version being left stores
     * its live question and everything after it; the version being shown brings
     * back its own question and its own tail, later turns included. Navigation
     * only — unlike editing, it requests nothing from the model.
     * @param conversationId - conversation holding the turn.
     * @param messageId - user message whose version changes.
     * @param target - zero-based version to show.
     * @returns whether the transcript changed.
     */
    function switchVersion(conversationId, messageId, target) {
      const conversation = store.data.conversations.find(entry => entry.id === conversationId)
      if (conversation === undefined || liveRuns.has(conversationId)) return false
      const index = conversation.messages.findIndex(message => message.id === messageId)
      if (index === -1) return false
      const message = conversation.messages[index]
      const variants = Array.isArray(message.variants) ? message.variants : []
      if (message.role !== 'user' || variants.length === 0) return false
      const current = versionIndexOf(message)
      const wanted = Math.trunc(Number(target))
      if (!Number.isFinite(wanted)) return false
      const next = Math.max(0, Math.min(variants.length - 1, wanted))
      if (next === current) return false

      const tail = conversation.messages.splice(index + 1)
      message.variant = current
      captureVersion(message, tail)

      const chosen = variants[next]
      message.variant = next
      message.text = chosen.text
      if (Array.isArray(chosen.attachments) && chosen.attachments.length > 0) {
        message.attachments = chosen.attachments
      } else {
        delete message.attachments
      }
      const restored = Array.isArray(chosen.tail) ? chosen.tail : []
      // The restored tail is the live thread again; keeping it on the version
      // record too would store the same replies twice.
      delete chosen.tail
      conversation.messages.push(...restored)
      conversation.updatedAt = Date.now()
      store.emit()
      store.saveSoon()
      return true
    }

    /**
     * Show another version of a regenerated reply. Unlike a question version, a
     * reply version swaps only the answer's own contents: the question and any
     * later turns stay where they are.
     * @param conversationId - conversation holding the reply.
     * @param messageId - assistant message whose version changes.
     * @param target - zero-based version to show.
     * @returns whether the reply changed.
     */
    function switchReplyVersion(conversationId, messageId, target) {
      const conversation = store.data.conversations.find(entry => entry.id === conversationId)
      if (conversation === undefined || liveRuns.has(conversationId)) return false
      const message = conversation.messages.find(entry => entry.id === messageId)
      if (message === undefined) return false
      const variants = Array.isArray(message.variants) ? message.variants : []
      if (message.role !== 'assistant' || variants.length === 0) return false
      const current = versionIndexOf(message)
      const wanted = Math.trunc(Number(target))
      if (!Number.isFinite(wanted)) return false
      const next = Math.max(0, Math.min(variants.length - 1, wanted))
      if (next === current) return false

      // Leaving a version: keep what it reads as right now (it may have been
      // restored from storage and carry no fresh snapshot).
      message.variant = current
      variants[current] = replySnapshot(message)
      message.variant = next
      applyReply(message, variants[next])
      conversation.updatedAt = Date.now()
      store.emit()
      store.saveSoon()
      return true
    }

    /**
     * Regenerate the newest reply. The answer being replaced is kept as a stored
     * version instead of being dropped, so a reply gets the same switcher an
     * edited question has; the reply node itself is reused, so its versions and
     * its row identity stay put.
     * @param conversationId - conversation being regenerated.
     * @param effort - validated reasoning effort for this conversation.
     * @param options - `rich` override used by the plain-text retry.
     */
    async function regenerate(conversationId, effort, options = {}) {
      const conversation = store.data.conversations.find(entry => entry.id === conversationId)
      if (conversation === undefined || liveRuns.has(conversationId)) return
      // Older builds could leave two replies in a row; keep only the newest.
      while (conversation.messages.length >= 2
        && conversation.messages.at(-1).role === 'assistant'
        && conversation.messages.at(-2).role === 'assistant') {
        conversation.messages.pop()
      }
      if (!conversation.messages.some(message => message.role === 'user')) return
      const last = conversation.messages.at(-1)
      if (last === undefined) return

      let assistant
      if (last.role === 'assistant') {
        assistant = last
        const variants = Array.isArray(assistant.variants) ? assistant.variants : []
        assistant.variants = variants
        if (variants.length === 0) {
          // The first regeneration makes the answer on screen version 1.
          variants.push(replySnapshot(assistant))
        } else {
          // Leaving a restored earlier version: keep what it reads as now.
          assistant.variant = versionIndexOf(assistant)
          variants[assistant.variant] = replySnapshot(assistant)
        }
        // The new answer is generated below; its record is empty until it is
        // captured when the reader switches away from it.
        variants.push({ id: newId('version'), createdAt: Date.now() })
        assistant.variant = variants.length - 1
      }

      const selection = {
        provider: conversation.provider || store.data.selection?.provider,
        model: conversation.model || store.data.selection?.model,
        ...(effort === undefined ? {} : { reasoningEffort: effort }),
      }
      await runCompletion(conversationId, selection, () => {}, {
        ...options,
        ...(assistant === undefined ? {} : { assistant }),
      })
    }

    async function runCompletion(conversationId, selection, rerender, options = {}) {
      const conversation = store.data.conversations.find(entry => entry.id === conversationId)
      if (conversation === undefined) return
      if (selection.provider === undefined || selection.model === undefined
        || selection.provider === '' || selection.model === '') {
        if (options.assistant === undefined) {
          conversation.messages.push({
            id: newId('assistant'),
            role: 'assistant',
            text: '',
            error: 'no-model',
            createdAt: Date.now(),
          })
        } else {
          // Regenerating reused a reply node; show the failure in that version
          // instead of appending a second reply.
          resetReply(options.assistant)
          options.assistant.error = 'no-model'
        }
        store.emit()
        store.saveSoon()
        return
      }

      // A rich turn asks for an OpenUI Lang program; `options.rich` lets the
      // plain-text retry of a failed rich reply opt out for one attempt.
      const rich = options.rich !== undefined ? options.rich === true : conversation.rich === true

      const assistant = options.assistant ?? {
        id: newId('assistant'),
        role: 'assistant',
        text: '',
        reasoning: '',
        createdAt: Date.now(),
        provider: selection.provider,
        model: selection.model,
        ...(rich ? { format: 'openui', richLibrary: 'chat' } : {}),
      }
      if (options.assistant === undefined) {
        conversation.messages.push(assistant)
      } else {
        // Reuse the reply node: clear its contents, keep its versions, and let
        // the new answer stream into the same message.
        resetReply(assistant)
        assistant.provider = selection.provider
        assistant.model = selection.model
        if (rich) {
          assistant.format = 'openui'
          assistant.richLibrary = 'chat'
        }
      }
      const controller = new AbortController()
      // One consumption record per generation: repeated usage events for this
      // stream replace each other, while a regenerate or retry gets a new id.
      const usageRecordId = newId('bill')
      const usageRecordedAt = Date.now()
      liveRuns.set(conversationId, { controller })
      store.emit()

      let pending = false
      const schedule = () => {
        if (pending) return
        pending = true
        window.requestAnimationFrame(() => {
          pending = false
          store.emit()
          rerender()
        })
      }

      const history = conversation.messages.filter(message => message.id !== assistant.id)
      const lastUser = [...history].reverse().find(message => message.role === 'user')

      const addQueries = queries => {
        if (!Array.isArray(queries) || queries.length === 0) return
        const merged = assistant.searchQueries === undefined ? [] : assistant.searchQueries.slice()
        for (const query of queries) {
          if (typeof query !== 'string' || query.length === 0) continue
          if (merged.includes(query)) continue
          if (merged.length >= 20) break
          merged.push(query)
        }
        if (merged.length > 0) assistant.searchQueries = merged
      }

      const payload = {
        provider: selection.provider,
        model: selection.model,
        messages: history
          .filter(message => typeof message.text === 'string'
            && (message.text.length > 0 || (Array.isArray(message.attachments) && message.attachments.length > 0)))
          .map(message => ({
            role: message.role,
            // A turn that carries only files still needs a body for the Host
            // to fold them into.
            content: message.text.length > 0
              ? message.text
              : message.attachments.map(attachment => attachment.name).join('、'),
          })),
        ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
        ...(rich ? { system: richSystemPrompt() + richTurnHint(history) } : {}),
        ...(rich ? { rich: true } : {}),
        ...(lastUser?.webSearch === true ? { webSearch: true } : {}),
        ...(lastUser?.attachments === undefined ? {} : {
          attachments: lastUser.attachments.map(attachment => ({
            name: attachment.name,
            content: attachment.content,
          })),
        }),
      }

      // Thinking time is measured from the deltas themselves, not from the
      // request: provider queueing and tool execution are not thinking.
      const clock = typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? () => performance.now()
        : () => Date.now()
      let reasoningMark = 0
      let reasoningMs = 0
      const startReasoning = () => {
        if (reasoningMark === 0) reasoningMark = clock()
      }
      const stopReasoning = () => {
        if (reasoningMark === 0) return
        reasoningMs += Math.max(0, clock() - reasoningMark)
        reasoningMark = 0
      }
      const sealReasoning = () => {
        stopReasoning()
        if (reasoningMs > 0) assistant.reasoningMs = Math.round(reasoningMs)
      }

      const addRead = url => {
        if (typeof url !== 'string' || url.length === 0) return
        const reads = assistant.searchReads === undefined ? [] : assistant.searchReads.slice()
        if (reads.includes(url) || reads.length >= 20) return
        reads.push(url)
        assistant.searchReads = reads
      }

      try {
        await streamCompletion(payload, event => {
          if (event.type === 'text') {
            stopReasoning()
            assistant.reasoningActive = false
            assistant.text += event.text
            assistant.searchStatus = undefined
            schedule()
          } else if (event.type === 'reasoning') {
            startReasoning()
            assistant.reasoningActive = true
            assistant.reasoning = (assistant.reasoning ?? '') + event.text
            assistant.searchStatus = undefined
            schedule()
          } else if (event.type === 'reasoning-end') {
            stopReasoning()
            assistant.reasoningActive = false
            schedule()
          } else if (event.type === 'usage') {
            assistant.usage = event.usage
            const calls = Number(event.usage?.calls)
            recordUsage(conversation, usageRecordId, {
              kind: 'reply',
              provider: selection.provider,
              model: selection.model,
              calls: Number.isFinite(calls) && calls > 0 ? Math.trunc(calls) : 1,
              at: usageRecordedAt,
              usage: event.usage,
            })
            store.saveSoon()
            schedule()
          } else if (event.type === 'search-start') {
            stopReasoning()
            assistant.reasoningActive = false
            assistant.searchStatus = { kind: 'start' }
            schedule()
          } else if (event.type === 'search-round') {
            stopReasoning()
            assistant.reasoningActive = false
            const queries = Array.isArray(event.queries)
              ? event.queries.filter(query => typeof query === 'string' && query.length > 0)
              : []
            const reused = Number.isFinite(event.reused) ? event.reused : 0
            const fresh = Number.isFinite(event.fresh)
              ? event.fresh
              : reused > 0 && reused >= queries.length ? 0 : queries.length
            addQueries(queries)
            // `queries` carries only the new queries of a mixed call; an
            // all-reused call repeats the requested list and says so.
            if (fresh === 0) {
              assistant.searchStatus = { kind: 'reused', count: reused, queries: queries.slice(0, 4) }
            } else {
              assistant.searchRounds = (Number(assistant.searchRounds) || 0) + 1
              assistant.searchStatus = {
                kind: 'round',
                round: Number.isFinite(event.round) ? event.round : 1,
                count: fresh,
                queries: queries.slice(0, 4),
                reused,
              }
            }
            schedule()
          } else if (event.type === 'search-fetch') {
            stopReasoning()
            assistant.reasoningActive = false
            const url = typeof event.url === 'string' ? event.url : ''
            const host = typeof event.host === 'string' && event.host.length > 0
              ? event.host
              : hostOfUrl(url)
            assistant.searchStatus = { kind: 'read', host }
            schedule()
          } else if (event.type === 'search-read') {
            stopReasoning()
            assistant.reasoningActive = false
            const url = typeof event.url === 'string' ? event.url : ''
            const host = typeof event.host === 'string' && event.host.length > 0
              ? event.host
              : hostOfUrl(url)
            addRead(url)
            assistant.searchStatus = { kind: 'read', host }
            schedule()
          } else if (event.type === 'search-error') {
            stopReasoning()
            assistant.reasoningActive = false
            assistant.searchStatus = { kind: 'error', message: text(event.message).slice(0, 160) }
            schedule()
          } else if (event.type === 'search') {
            stopReasoning()
            assistant.reasoningActive = false
            if (Array.isArray(event.sources) && event.sources.length > 0) assistant.sources = event.sources
            addQueries(event.queries)
            assistant.searchStatus = {
              kind: 'found',
              count: Array.isArray(event.sources) ? event.sources.length : 0,
            }
            schedule()
          } else if (event.type === 'search-failed') {
            assistant.reasoningActive = false
            assistant.webSearchFailed = true
            if (typeof event.message === 'string' && event.message.length > 0) {
              assistant.searchError = event.message.slice(0, 300)
            }
            assistant.searchStatus = undefined
            schedule()
          } else if (event.type === 'finish') {
            sealReasoning()
            assistant.reasoningActive = false
            if (event.reason?.kind === 'aborted') assistant.stopReason = 'aborted'
            else if (event.reason?.kind === 'error') {
              assistant.error = event.reason.failure?.message ?? 'unknown error'
              reportDiag('chat-error', `${assistant.error} | web=${lastUser?.webSearch === true}`)
            }
            assistant.searchStatus = undefined
            schedule()
          } else if (event.type === 'error') {
            sealReasoning()
            assistant.reasoningActive = false
            assistant.error = event.message
            assistant.searchStatus = undefined
            schedule()
          }
        }, controller.signal)
      } catch (error) {
        sealReasoning()
        if (controller.signal.aborted) assistant.stopReason = 'aborted'
        else {
          assistant.error = error instanceof Error ? error.message : String(error)
          reportDiag('chat-error', `${assistant.error} | web=${lastUser?.webSearch === true}`)
        }
      } finally {
        sealReasoning()
        assistant.reasoningActive = false
        assistant.searchStatus = undefined
        if (liveRuns.get(conversationId)?.controller === controller) liveRuns.delete(conversationId)
        conversation.updatedAt = Date.now()
        store.emit()
        store.saveSoon()
        rerender()
      }
    }

    /* ------------------------------------------------------------------ *
     * Glyphs
     * ------------------------------------------------------------------ */

    function SendGlyph() {
      return h('svg', { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': true, focusable: 'false' },
        h('path', {
          d: 'M8 12.8V3.6M8 3.6L3.9 7.7M8 3.6l4.1 4.1',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.7,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }))
    }

    function StopGlyph() {
      return h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, focusable: 'false' },
        h('rect', { x: 3.6, y: 3.6, width: 8.8, height: 8.8, rx: 1.8, fill: 'currentColor' }))
    }

    function ClipGlyph() {
      return h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, focusable: 'false' },
        h('path', {
          d: 'M10.6 4.7 5.7 9.6a1.9 1.9 0 0 0 2.7 2.7l5.1-5.1a3.4 3.4 0 0 0-4.8-4.8L3 8a4.9 4.9 0 0 0 6.9 6.9',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.5,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        }))
    }

    /** The rich-reply mark: a four-point sparkle with a small accent. */
    function SparkGlyph() {
      return h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, focusable: 'false' },
        h('path', {
          d: 'M7.4 2.6 8.7 6.1 12.2 7.4 8.7 8.7 7.4 12.2 6.1 8.7 2.6 7.4 6.1 6.1Z',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.2,
          'stroke-linejoin': 'round',
        }),
        h('path', {
          d: 'M12.4 2.4v2.2M11.3 3.5h2.2',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.1,
          'stroke-linecap': 'round',
        }))
    }

    function GlobeGlyph() {
      return h('svg', { viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, focusable: 'false' },
        h('circle', { cx: 8, cy: 8, r: 5.6, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4 }),
        h('path', {
          d: 'M2.6 8h10.8M8 2.4c1.7 1.6 2.6 3.5 2.6 5.6S9.7 12 8 13.6C6.3 12 5.4 10.1 5.4 8S6.3 4 8 2.4Z',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.2,
        }))
    }

    /** Sparkle used by the reasoning disclosure. */
    function ThinkGlyph() {
      return SmallGlyph([
        h('path', {
          d: 'M8 2.3 9.2 5.6 12.5 6.8 9.2 8 8 11.3 6.8 8 3.5 6.8 6.8 5.6 8 2.3Z',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.25,
          'stroke-linejoin': 'round',
        }),
        h('path', {
          d: 'M12.4 11.2 13 12.7 14.5 13.3 13 13.9 12.4 15.4 11.8 13.9 10.3 13.3 11.8 12.7 12.4 11.2Z',
          fill: 'currentColor',
          opacity: 0.55,
        }),
      ])
    }

    /** Pushpin used by the history column's pin toggle. */
    function PinGlyph(props) {
      const filled = props.filled === true
      return h('svg', {
        viewBox: '0 0 24 24',
        width: 13,
        height: 13,
        'aria-hidden': true,
        focusable: 'false',
        className: 'dsh-chat-pin-glyph',
      },
      h('path', {
        d: 'M16 3H8c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3V5h1c.55 0 1-.45 1-1s-.45-1-1-1Z',
        fill: filled ? 'currentColor' : 'none',
        stroke: 'currentColor',
        'stroke-width': 1.4,
        'stroke-linejoin': 'round',
      }))
    }

    /** 16px stroke glyph shared by the compact icon buttons. */
    function SmallGlyph(paths, width = 14) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width,
        height: width,
        'aria-hidden': true,
        focusable: 'false',
        className: 'dsh-chat-glyph',
      }, ...paths)
    }

    function strokePath(d, extra = {}) {
      return h('path', {
        d,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.5,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        ...extra,
      })
    }

    function PlusGlyph() {
      return SmallGlyph([strokePath('M8 3.2v9.6M3.2 8h9.6')])
    }

    /** Text-wrap mark for the code block header. */
    function WrapGlyph() {
      return SmallGlyph([
        strokePath('M2.5 4h11M2.5 8h8.3a2.2 2.2 0 0 1 0 4.4H8'),
        strokePath('M9.8 10.7 8 12.5l1.8 1.8'),
      ])
    }

    /** Downward arrow for "back to the latest reply". */
    function DownGlyph() {
      return SmallGlyph([strokePath('M8 3v9.4M4 8.8l4 4 4-4')], 16)
    }

    /** Magnifier for the history search box. */
    function SearchGlyph() {
      return SmallGlyph([
        h('circle', { cx: 7, cy: 7, r: 4.4, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5 }),
        strokePath('M10.4 10.4 13.6 13.6'),
      ])
    }

    /**
     * The shell's own New Session glyph — product icon `new-chat-outline` at
     * medium weight, whose 1.3px stroke does not scale with the icon — so
     * Chat's button carries the same mark as the Agent column's. `currentColor`
     * lets the button keep its own ink.
     */
    const NEW_SESSION_ICON_PATHS = [
            'M2.37091 11.2501C1.58745 9.89288 1.32067 8.29835 1.61969 6.76006C1.91872 5.22177 2.76342 3.8433 3.99826 2.87846C5.2331 1.91362 6.77494 1.42737 8.33988 1.50925C9.90482 1.59113 11.3875 2.23562 12.5149 3.32406C13.6425 4.41269 14.3387 5.87206 14.4754 7.4334C14.612 8.99474 14.18 10.5529 13.2587 11.8209C12.3375 13.0888 10.9891 13.9813 9.46194 14.3337C8.18691 14.628 6.85895 14.5294 5.64989 14.0605C5.1712 13.8748 4.76962 13.4932 4.26534 13.3967C3.67413 13.2835 2.95257 13.5598 2.03794 14.3337',
      'M8 5V11',
      'M5 8H11',
    ]

    function NewSessionGlyph(props) {
      const size = Number.isFinite(props.size) ? props.size : 14
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        'stroke-width': 1.3,
        'aria-hidden': true,
        focusable: 'false',
        className: 'dsh-chat-glyph',
      }, NEW_SESSION_ICON_PATHS.map((d, index) => h('path', {
        key: index,
        d,
        stroke: 'currentColor',
        'vector-effect': 'non-scaling-stroke',
      })))
    }

    function CopyGlyph() {
      return SmallGlyph([
        h('rect', {
          x: 3.2, y: 5.8, width: 7, height: 7, rx: 1.8,
          fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5,
        }),
        strokePath('M6.2 5.8V4.6a1.4 1.4 0 0 1 1.4-1.4h4.2a1.4 1.4 0 0 1 1.4 1.4v4.2a1.4 1.4 0 0 1-1.4 1.4h-1.2'),
      ])
    }

    function RegenerateGlyph() {
      return SmallGlyph([
        strokePath('M13.1 8a5.1 5.1 0 1 1-1.6-3.7'),
        strokePath('M13.1 3.1v2.6h-2.6'),
      ])
    }

    function EditGlyph() {
      return SmallGlyph([
        strokePath('M9.6 3.9l2.5 2.5'),
        strokePath('M3.2 12.8l.6-2.7 6.1-6.1a1.3 1.3 0 0 1 1.8 0l.6.6a1.3 1.3 0 0 1 0 1.8l-6.1 6.1-3 .3Z'),
      ])
    }

    function TrashGlyph() {
      return SmallGlyph([
        strokePath('M3.3 5.2h9.4'),
        strokePath('M6.5 5.2V4a1.1 1.1 0 0 1 1.1-1.1h.8A1.1 1.1 0 0 1 9.5 4v1.2'),
        strokePath('M4.6 5.2l.4 7.1a1.2 1.2 0 0 0 1.2 1.1h3.6a1.2 1.2 0 0 0 1.2-1.1l.4-7.1'),
      ])
    }

    function CloseGlyph() {
      return SmallGlyph([strokePath('M4.6 4.6l6.8 6.8M11.4 4.6l-6.8 6.8')], 10)
    }

    /** Chevron that points right when closed and down when open. */
    function DisclosureGlyph(props) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 12,
        height: 12,
        'aria-hidden': true,
        focusable: 'false',
        className: 'dsh-chat-disclosure-glyph',
        'data-open': props.open === true ? '' : undefined,
      }, strokePath('M6.2 3.8 10.4 8l-4.2 4.2', { 'stroke-width': 1.6 }))
    }

    /** Chevron used by the version switcher; mirrored for the earlier version. */
    function VersionGlyph(props) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 11,
        height: 11,
        'aria-hidden': true,
        focusable: 'false',
        className: 'dsh-chat-version-glyph',
        'data-direction': props.direction === 'previous' ? 'previous' : 'next',
      }, strokePath('M6.2 3.8 10.4 8l-4.2 4.2', { 'stroke-width': 1.7 }))
    }

    /* ------------------------------------------------------------------ *
     * Styles
     * ------------------------------------------------------------------ */

    const MODE_CSS = `
/* ---- Agent / Chat mode switch (also renders in the host sidebar) ------- */
.dsh-chat-modes {
  flex: none;
  display: flex;
  align-items: center;
  gap: 20px;
  height: 32px;
  margin: 0 0 6px;
  padding: 0 4px;
  box-sizing: border-box;
  border-bottom: 1px solid var(--dsw-alias-border-l3);
}
.dsh-chat-mode {
  position: relative;
  height: 32px;
  padding: 0;
  border: 0;
  background: transparent;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 45%, var(--dsw-alias-label-secondary));
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 16px;
  cursor: pointer;
  transition: color 160ms var(--dsh-chat-ease, cubic-bezier(0.2, 0.7, 0.3, 1));
}
.dsh-chat-mode:hover { color: var(--dsw-alias-label-primary); }
.dsh-chat-mode[data-active] {
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 84%, var(--dsw-alias-label-primary));
}
.dsh-chat-mode[data-active]::after {
  content: '';
  position: absolute;
  left: 0; right: 0; bottom: -1px;
  height: 2px; border-radius: 2px;
  background: var(--dsw-alias-state-business-primary);
  transform-origin: center;
  animation: dsh-chat-mode-line 240ms var(--dsh-chat-ease-out, cubic-bezier(0.16, 1, 0.3, 1)) both;
}
@keyframes dsh-chat-mode-line {
  from { transform: scaleX(0.35); opacity: 0.4; }
  to { transform: none; opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-chat-mode, .dsh-chat-mode::after, .dsh-chat-rail-mode {
    animation: none !important; transition: none !important;
  }
}
.dsh-chat-mode:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.dsh-chat-mode-stack {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
}
.dsh-chat-mode-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  width: 100%;
}
/* Wraps the frame's New Session button in the rail so a capture handler can
   start a new chat while Chat is active. No box of its own: the host row and
   the caption's fixed positioning of the button are left exactly as they
   were. */
.dsh-chat-newsession-hook { display: contents; }
.dsh-chat-rail-mode {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-md);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
}
.dsh-chat-rail-mode:hover { background: var(--dsw-alias-interactive-bg-hover); }
.dsh-chat-rail-mode[data-active] {
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 84%, var(--dsw-alias-label-primary));
}
.dsh-chat-rail-mode:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: -2px;
}
`

    /**
     * The stage curtain lives in the frame's `shell.overlay` seat, so it exists
     * even while neither the Chat panel nor its stylesheet is mounted. Its
     * opacity is driven imperatively by the stage controller; only opacity is
     * ever transitioned here.
     */
    const STAGE_CSS = `
    .dsh-chat-curtain {
  position: absolute;
  inset: 0;
  z-index: 1000;
  background: var(--dsw-alias-bg-base);
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}
/* The wash is promoted only while it runs: a permanent full-screen layer
   would keep a screen-sized texture alive for nothing. */
.dsh-chat-curtain[data-phase] { will-change: opacity; }
@media (prefers-reduced-motion: reduce) {
  .dsh-chat-curtain { transition: none !important; }
}
/* The frame's New Session button (the caption row on Windows, the rail on the
   web) is shown by the frame whenever the Agent column is collapsed. While
   Chat is on screen with its own column open, that button has no counterpart
   in Agent (whose button appears only once its column is closed), so it is
   hidden until Chat's column is collapsed too. Both wrappers this plugin puts
   around the forwarded button are covered: the wide row and the rail hook. */
html[data-dsh-chat-column='open'] .dsh-chat-newsession-hook,
html[data-dsh-chat-column='open'] .dsh-chat-mode-row,
html[data-dsh-chat-stage='busy'] .dsh-chat-newsession-hook,
html[data-dsh-chat-column='open'] [data-shell-leading] button:not([data-sidebar-opener]),
html[data-dsh-chat-stage='busy'] [data-shell-leading] button:not([data-sidebar-opener]) {
  display: none !important;
}
/* The caption menus ("应用", "编辑", …) are a shell element placed at
   var(--dsh-windows-menu-start, 48px). The sidebar plugin defines that
   variable as 84px while the Agent column is collapsed, to reserve the New
   Session button's place; with the column expanded the variable is simply
   undefined and the shell's own fallback applies. With the button hidden the
   menus must sit as if no button were shown, so the variable is set back to
   its guaranteed-invalid value ("initial"): the shell then uses its own
   fallback — the very offset it has with an open column — with nothing
   hard-coded or measured here. */
html[data-windows-titlebar][data-dsh-chat-column='open'],
html[data-windows-titlebar][data-dsh-chat-stage='busy'] {
  --dsh-windows-menu-start: initial !important;
}
/* The Agent column's opening move on the exit. The host eases its tracks for
   300ms on a symmetric curve, which starts slowly — on the exit that reads as
   a hesitation rather than an arrival, because the reader's eye is still on
   the surface that just appeared. This shortens the run and puts it on the
   plugin's own decelerating curve, the one the Chat side's settle already
   uses, so the two directions read as the same motion. The host's own
   collapse and the user's own column toggles are untouched: this is scoped
   to the frame's track and handle while the exit's marker is set. */
html[data-dsh-chat-expand='fast'] [data-animating],
html[data-dsh-chat-expand='fast'] [data-animating] [data-side] {
  transition:
    grid-template-columns ${STAGE_EXPAND_MS}ms cubic-bezier(0.16, 1, 0.3, 1),
    left ${STAGE_EXPAND_MS}ms cubic-bezier(0.16, 1, 0.3, 1) !important;
}
`

    const CSS = `
/* ---- foundations ------------------------------------------------------- */
.dsh-chat-page {
  /* Colour roles. The accent follows the host's business blue so the Agent /
     Chat switch, links, the context ring, active rows and primary buttons all
     read as one system. The violet is a second, decorative tint used only in
     soft gradients and the empty-state halo. Text-safe variants are mixed with
     the theme ink, so one declaration works in both themes. */
  --dsh-chat-accent: var(--dsw-alias-state-business-primary, #4d6bfe);
  --dsh-chat-accent-strong: color-mix(in srgb, var(--dsh-chat-accent) 82%, var(--dsw-alias-label-primary));
  --dsh-chat-accent-text: color-mix(in srgb, var(--dsh-chat-accent) 84%, var(--dsw-alias-label-primary));
  --dsh-chat-accent-soft: color-mix(in srgb, var(--dsh-chat-accent) 9%, transparent);
  --dsh-chat-accent-line: color-mix(in srgb, var(--dsh-chat-accent) 26%, transparent);
  --dsh-chat-accent-2: #7460f5;
  --dsh-chat-accent-2-soft: color-mix(in srgb, #7460f5 9%, transparent);
  --dsh-chat-aurora-1: color-mix(in srgb, var(--dsh-chat-accent) 10%, transparent);
  --dsh-chat-aurora-2: color-mix(in srgb, var(--dsh-chat-accent-2) 8%, transparent);
  --dsh-chat-on-accent: #ffffff;
  /* Text-bearing primary controls use the deeper pair of both hues, so their
     small labels keep AA contrast; the brighter pair stays on icons and washes. */
  --dsh-chat-action-bg: linear-gradient(135deg, var(--dsh-chat-accent-strong),
    color-mix(in srgb, var(--dsh-chat-accent-2) 80%, var(--dsw-alias-label-primary)));
  --dsh-chat-surface: color-mix(in srgb, var(--dsw-alias-label-primary) 3.5%, transparent);
  --dsh-chat-surface-strong: color-mix(in srgb, var(--dsw-alias-label-primary) 6.5%, transparent);
  --dsh-chat-panel: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base));
  --dsh-chat-hairline: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent);
  --dsh-chat-hairline-soft: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
  --dsh-chat-shadow-soft: 0 1px 2px rgb(15 17 21 / 4%), 0 10px 28px rgb(15 17 21 / 5%);
  --dsh-chat-shadow: 0 2px 4px rgb(15 17 21 / 5%), 0 18px 44px rgb(15 17 21 / 12%);
  --dsh-chat-ease: cubic-bezier(0.2, 0.7, 0.3, 1);
  --dsh-chat-ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --dsh-chat-radius-xs: 6px;
  --dsh-chat-radius-sm: 9px;
  --dsh-chat-radius-md: 12px;
  --dsh-chat-radius-lg: 16px;
  --dsh-chat-radius-xl: 22px;
  /* The reading column is fluid until this ceiling, so the left column's width
     genuinely changes how much transcript and rich content can be seen. */
  --dsh-chat-column-max: 1200px;
  /* With a turn rail present the left gutter grows just enough to keep the
     ticks out of the transcript; the composer uses the same padding so their
     edges stay aligned. */
  --dsh-chat-gutter: 24px;
  --dsh-chat-rail-gutter: 18px;
  --dsh-chat-pad-left: var(--dsh-chat-gutter);
  --dsh-chat-pad-right: var(--dsh-chat-gutter);
  /* --dsh-chat-sidebar-width is written inline by the panel (see
     resolveSidebarWidth); the column's var() fallback covers a missing value. */
  display: flex; flex-direction: column; flex: 1 1 auto; align-self: stretch;
  height: 100%; min-height: 320px; width: 100%; box-sizing: border-box; overflow: hidden;
  /* The page is the query container every responsive rule measures against:
     its own width, not the window's, is what the reader sees. */
  position: relative; container-type: inline-size; container-name: chat;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  font-family: var(--dsw-font-family); font-size: 15px; line-height: 1.6;
  -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
}
body[data-ds-dark-theme] .dsh-chat-page {
  --dsh-chat-accent-soft: color-mix(in srgb, var(--dsh-chat-accent) 14%, transparent);
  --dsh-chat-accent-line: color-mix(in srgb, var(--dsh-chat-accent) 30%, transparent);
  --dsh-chat-accent-2: #b3a0ff;
  --dsh-chat-accent-2-soft: color-mix(in srgb, #b3a0ff 14%, transparent);
  --dsh-chat-aurora-1: color-mix(in srgb, var(--dsh-chat-accent) 15%, transparent);
  --dsh-chat-aurora-2: color-mix(in srgb, var(--dsh-chat-accent-2) 11%, transparent);
  --dsh-chat-on-accent: #10121a;
  --dsh-chat-surface: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, transparent);
  --dsh-chat-surface-strong: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent);
  --dsh-chat-hairline: color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent);
  --dsh-chat-hairline-soft: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent);
  --dsh-chat-shadow-soft: 0 1px 2px rgb(0 0 0 / 35%), 0 14px 36px rgb(0 0 0 / 35%);
  --dsh-chat-shadow: 0 2px 6px rgb(0 0 0 / 40%), 0 24px 56px rgb(0 0 0 / 50%);
}
.dsh-chat-rail-glyph { display: block; }
.dsh-chat-glyph { display: block; flex: none; }
/* Available to assistive tech, invisible on screen. */
.dsh-chat-sr-only {
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;
  overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0;
}

/* ---- header ------------------------------------------------------------ */
.dsh-chat-head {
  flex: none; display: flex; align-items: center; gap: 10px;
  height: 52px; padding: 0 16px; box-sizing: border-box;
  border-bottom: 0.5px solid var(--dsw-alias-border-l3);
}
.dsh-chat-head-title {
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  margin: 0;
  font-size: 14px; font-weight: 600; letter-spacing: 0.004em;
}
.dsh-chat-whale { display: block; flex: none; }
/* Brand lockup mirrors the DSH shell's own logo row: a 60px row (40px, unpadded,
   under the Windows titlebar) whose lockup is one button — the shell's own
   New Session shortcut — holding a 24px mark riding the text ink and the
   official wordmark, 5px apart in a 24px identity box, then the mode it opens.
   No tile or badge around the whale and no hover chrome: the pointer is the
   only affordance. Mark and mode tag are flex: none, and the narrowest column
   (220px) still holds mark, wordmark and tag with room to spare, so the tag is
   never dropped however the column is dragged. Only when Chat also draws its
   own collapse toggle — the fallback for a host that refuses the shared
   button — does the wordmark give up a few pixels (it scales, it is never
   clipped) so the tag still fits beside that toggle. */
.dsh-chat-wordmark {
  display: block; flex: 0 1 auto; min-width: 72px; height: auto;
  color: var(--dsw-alias-label-primary);
}
.dsh-chat-rail-brand {
  flex: none; display: flex; align-items: center; justify-content: flex-end; gap: 8px;
  height: 60px; min-width: 0; box-sizing: border-box; overflow: hidden;
}
.dsh-chat-brand {
  flex: 1; min-width: 0; display: inline-flex; align-items: center; overflow: hidden;
  padding: 8px 0 8px 8px; margin: 0; border: 0; border-radius: 0;
  background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer;
}
.dsh-chat-brand:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: -2px; }
.dsh-chat-brand-identity {
  display: inline-flex; align-items: center; gap: 5px; height: 24px; min-width: 0;
}
.dsh-chat-brand-mark {
  flex: none; display: inline-flex; align-items: center; justify-content: center;
  color: var(--dsw-alias-label-primary);
}
.dsh-chat-brand-mode {
  flex: none; display: inline-flex; align-items: center; height: 18px; margin-left: 3px; padding: 0 7px;
  border-radius: 6px;
  background: linear-gradient(135deg, var(--dsh-chat-accent-soft), var(--dsh-chat-accent-2-soft));
  color: var(--dsh-chat-accent-text);
  font-size: 11px; font-weight: 600; line-height: 18px; letter-spacing: 0.03em;
}
.dsh-chat-sidebar-toggle { flex: none; }
.dsh-chat-head-leading { display: flex; align-items: center; gap: 2px; margin-left: -6px; }
/* Match the shell's titlebar adjustments: a 40px unpadded row, the identity
   nudged down 1px and the mark right 1px. */
html[data-windows-titlebar] .dsh-chat-rail-brand { height: 40px; }
html[data-windows-titlebar] .dsh-chat-brand { padding: 0 0 0 8px; }
html[data-windows-titlebar] .dsh-chat-brand-identity { transform: translateY(1px); }
html[data-windows-titlebar] .dsh-chat-brand-mark { transform: translateX(1px); }
/* On macOS the Chat column becomes the window's left edge when the Agent
   sidebar collapses, so it must reserve the native titlebar area. Mirror the
   shell sidebar's geometry: a 40px top strip, then the 60px logo row with
   its 8px top padding, putting the lockup at y=58 below the traffic lights.
   Windows keeps its own titlebar rules above; this selector is macOS-only. */
html[data-platform='darwin'] .dsh-chat-history-content { padding-top: 40px; }
.dsh-chat-head-tools { margin-left: auto; display: flex; align-items: center; gap: 8px; min-width: 0; }
.dsh-chat-model-note {
  display: inline-flex; align-items: center; gap: 8px; max-width: 340px;
  font-size: 12px; color: var(--dsw-alias-label-secondary);
}
.dsh-chat-model-error { color: var(--dsw-alias-state-error-primary); }
.dsh-chat-inline-action {
  padding: 2px 8px; border: 1px solid var(--dsh-chat-hairline); border-radius: 7px;
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 11.5px; cursor: pointer;
}
.dsh-chat-inline-action:hover {
  border-color: var(--dsh-chat-accent-line); background: var(--dsh-chat-accent-soft); color: var(--dsh-chat-accent-text);
}
.dsh-chat-inline-action:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }

/* ---- left column ------------------------------------------------------- */
.dsh-chat-body { display: flex; flex: 1; min-height: 0; }
.dsh-chat-history {
  display: flex; flex-direction: column; width: var(--dsh-chat-sidebar-width, ${SIDEBAR_DEFAULT}px); flex: none; gap: 0;
  /* The conversation column keeps SIDEBAR_MAIN_MIN: a preference wider than the
     page allows is conceded here, and the stored preference is left alone. Below
     SIDEBAR_PAGE_MIN the panel stops rendering this column altogether. */
  max-width: calc(100% - ${SIDEBAR_MAIN_MIN}px);
  min-width: ${SIDEBAR_MIN}px;
  /* No horizontal padding here: the track must be able to close to a true
     zero. The inset lives on the content box below. */
  padding: 0 0 8px; box-sizing: border-box; overflow: hidden;
  border-right: 0.5px solid var(--dsw-alias-border-l3);
  background: var(--dsw-specific-sidebar-fill, var(--dsw-alias-bg-base));
}
/* Everything the column draws sits in one box that carries the inset. During a
   collapse or expand its width is pinned to the track's resting width by the
   panel, so text never re-wraps while the track moves; only its opacity and
   the track's width change. */
.dsh-chat-history-content {
  display: flex; flex-direction: column; flex: 1 1 auto; min-height: 0;
  container-type: inline-size; container-name: history;
  /* The 6px top inset is the shell sidebar's own, so the logo row sits at the
     same height in both columns. */
  padding: 6px 8px 0; box-sizing: border-box;
}
/* Under the Windows titlebar the shell keeps 6px between its logo row and the
   New Session row; the mode switch takes that gap here, so it starts where the
   Agent column's row starts and New chat lands level with New Session. */
html[data-windows-titlebar] .dsh-chat-history-content > .dsh-chat-modes,
html[data-platform='darwin'] .dsh-chat-history-content > .dsh-chat-modes { margin-top: 6px; }
/* The splitter is a zero-width flex item on the column border, so it rides the
   rendered width — including a conceded one — without position math. ::before is
   the 8px hit strip straddling the border; ::after is the 2px line that only
   appears while hovered, focused or dragged, matching the frame's own handles. */
.dsh-chat-resizer {
  position: relative; flex: none; width: 0; z-index: 6;
  cursor: col-resize; touch-action: none;
}
.dsh-chat-resizer::before {
  /* A 16px strip to grab; the line it draws stays 2px. */
  content: ''; position: absolute; top: 0; bottom: 0; left: -8px; width: 16px;
}
.dsh-chat-resizer::after {
  content: ''; position: absolute; top: 0; bottom: 0; left: -1px; width: 2px;
  border-radius: 1px; background: transparent;
  transition: background 120ms var(--dsh-chat-ease);
}
.dsh-chat-resizer:hover::after,
.dsh-chat-resizer[data-dragging]::after { background: var(--dsh-chat-accent-line); }
/* Keyboard focus has to be unmistakable on an 8px strip: a solid line, not a tint. */
.dsh-chat-resizer:focus-visible::after { background: var(--dsh-chat-accent); }
.dsh-chat-resizer:focus-visible { outline: none; }
/* Pointer capture keeps the events on the strip, but the cursor still follows
   whatever sits under the pointer, so the whole page states the drag. */
.dsh-chat-page[data-chat-resizing],
.dsh-chat-page[data-chat-resizing] * { cursor: col-resize; user-select: none; }
/* Same box and arrangement as the Agent column's New Session bar: a 38px bar
   whose 14px glyph and label sit centred, 6px apart. Only the ink is Chat's. */
.dsh-chat-new {
  flex: none; display: flex; align-items: center; justify-content: center; gap: 6px;
  height: 38px; padding: 8px 12px; box-sizing: border-box;
  margin: 0 0 10px; border: 0.5px solid var(--dsw-alias-border-l3); border-radius: var(--dsh-chat-radius-md);
  background: var(--dsw-alias-button-elevated-fill); color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 14px; font-weight: 500; line-height: 22px; cursor: pointer;
  transition: background 160ms var(--dsh-chat-ease), border-color 160ms var(--dsh-chat-ease),
    color 160ms var(--dsh-chat-ease), transform 160ms var(--dsh-chat-ease-out),
    box-shadow 180ms var(--dsh-chat-ease);
}
.dsh-chat-new-label { max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-chat-new:hover {
  background: var(--dsw-alias-button-floating-hover); border-color: var(--dsh-chat-accent-line);
  color: var(--dsh-chat-accent-text);
  box-shadow: 0 2px 8px color-mix(in srgb, var(--dsh-chat-accent) 12%, transparent);
}
.dsh-chat-new:active { transform: scale(0.992); }
.dsh-chat-new:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }
.dsh-chat-new .dsh-chat-glyph { color: var(--dsh-chat-accent); }
/* Search box under New session. */
.dsh-chat-history-search {
  flex: none; display: flex; align-items: center; gap: 6px; height: 30px; margin: 0 0 8px; padding: 0 4px 0 9px;
  border: 1px solid var(--dsh-chat-hairline); border-radius: var(--dsh-chat-radius-sm);
  background: var(--dsh-chat-surface); color: var(--dsw-alias-label-secondary);
  transition: border-color 160ms var(--dsh-chat-ease), box-shadow 160ms var(--dsh-chat-ease);
}
.dsh-chat-history-search:focus-within { border-color: var(--dsh-chat-accent); box-shadow: 0 0 0 1px var(--dsh-chat-accent); }
.dsh-chat-history-search-input {
  flex: 1; min-width: 0; height: 100%; padding: 0; border: 0; outline: 0; background: transparent;
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px;
}
.dsh-chat-history-search-input::placeholder { color: var(--dsw-alias-label-secondary); }
.dsh-chat-history-search-clear { width: 22px; height: 22px; }
/* In-place rename of a history row. */
.dsh-chat-history-rename {
  flex: 1; min-width: 0; height: 30px; margin: 0 4px; padding: 0 8px; box-sizing: border-box;
  border: 1px solid var(--dsh-chat-accent); border-radius: 8px; outline: 0;
  background: var(--dsh-chat-panel); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px;
}
.dsh-chat-history-empty { margin: 4px; padding: 6px 8px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-chat-history-groups {
  flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column;
  gap: 2px; margin: 0 -4px; padding: 0 4px 8px;
}
.dsh-chat-history-group { display: flex; flex-direction: column; }
.dsh-chat-history-group + .dsh-chat-history-group { margin-top: 2px; }
.dsh-chat-history-group-label {
  position: sticky; top: 0; z-index: 1;
  background: var(--dsw-specific-sidebar-fill, var(--dsw-alias-bg-base));
  padding: 14px 9px 5px; font-size: 11px; font-weight: 600; letter-spacing: 0.04em;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-chat-history-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.dsh-chat-history-item {
  position: relative; display: flex; align-items: center; border-radius: 10px;
  transition: background 160ms var(--dsh-chat-ease);
}
.dsh-chat-history-item::before {
  content: ''; position: absolute; left: 1px; top: 50%; width: 2px; height: 18px; margin-top: -9px;
  border-radius: 2px; background: var(--dsh-chat-accent); opacity: 0;
  transform: scaleY(0.35); transition: opacity 180ms var(--dsh-chat-ease), transform 240ms var(--dsh-chat-ease-out);
  pointer-events: none;
}
.dsh-chat-history-item:hover { background: var(--dsh-chat-surface); }
.dsh-chat-history-item[data-active] {
  background: linear-gradient(90deg, color-mix(in srgb, var(--dsh-chat-accent) 13%, transparent),
    color-mix(in srgb, var(--dsh-chat-accent) 4%, transparent));
}
.dsh-chat-history-item[data-active]::before { opacity: 1; transform: none; }
.dsh-chat-history-open {
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; padding: 8px 10px;
  border: 0; border-radius: 10px; background: transparent; color: inherit;
  font: inherit; text-align: left; cursor: pointer;
}
.dsh-chat-history-open:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: -2px; }
.dsh-chat-history-title {
  display: block; min-width: 0;
  font-size: 13px; line-height: 1.5; font-weight: 500;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.dsh-chat-history-item[data-active] .dsh-chat-history-title { color: var(--dsh-chat-accent); font-weight: 600; }
.dsh-chat-history-sub {
  display: block; min-width: 0;
  font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.dsh-chat-history-item[data-active] .dsh-chat-history-sub { color: var(--dsh-chat-accent-text); }
/* Hover marquee applies to the title only: the clipped title drops its
   ellipsis, both edges fade, and the inner span travels to the far edge at a
   constant measured speed. The preview line below only clips to its cell. */
.dsh-chat-history-title[data-marquee] {
  text-overflow: clip;
  mask-image: linear-gradient(to right, transparent, #000 12px, #000 calc(100% - 12px), transparent);
  animation: dsh-chat-history-arrive 0s var(--dsh-chat-marquee-duration) forwards;
}
.dsh-chat-history-title[data-marquee] > .dsh-chat-history-travel {
  display: inline-block;
  animation: dsh-chat-history-travel var(--dsh-chat-marquee-duration) linear forwards;
}
@keyframes dsh-chat-history-arrive {
  to { mask-image: linear-gradient(to right, transparent, #000 12px); }
}
@keyframes dsh-chat-history-travel {
  to { transform: translateX(calc(-1 * var(--dsh-chat-marquee-range))); }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-chat-history-title[data-marquee] {
    mask-image: linear-gradient(to right, transparent, #000 12px);
    animation: none;
  }
  .dsh-chat-history-title[data-marquee] > .dsh-chat-history-travel {
    animation: none;
    transform: translateX(calc(-1 * var(--dsh-chat-marquee-range)));
  }
}
.dsh-chat-history-tools {
  flex: none; display: none; align-items: center; gap: 1px; margin: 0 2px;
}
.dsh-chat-history-item:hover .dsh-chat-history-tools { display: inline-flex; }
.dsh-chat-history-item:has(:focus-visible) .dsh-chat-history-tools { display: inline-flex; }
.dsh-chat-history-item[data-pinned] .dsh-chat-history-pin { color: var(--dsh-chat-accent-text); }
@media (hover: none) {
  .dsh-chat-history-tools { display: inline-flex; }
}
.dsh-chat-pin-glyph { display: block; }

/* ---- shared controls --------------------------------------------------- */
.dsh-chat-icon-btn {
  display: inline-grid; place-items: center; width: 26px; height: 26px; flex: none;
  padding: 0; border: 0; border-radius: 8px; background: transparent;
  color: var(--dsw-alias-label-tertiary); cursor: pointer;
  transition: background 150ms var(--dsh-chat-ease), color 150ms var(--dsh-chat-ease),
    transform 160ms var(--dsh-chat-ease-out);
}
.dsh-chat-icon-btn:hover { background: var(--dsh-chat-surface-strong); color: var(--dsw-alias-label-primary); }
.dsh-chat-icon-btn:active { transform: scale(0.9); }
.dsh-chat-icon-btn:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }
.dsh-chat-icon-btn-danger:hover {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent);
  color: var(--dsw-alias-state-error-primary);
}

/* ---- conversation ------------------------------------------------------ */
.dsh-chat-main {
  display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0;
  /* A pair of very quiet aurora washes keeps the reading surface from reading
     as a flat sheet; both fade to nothing before they reach the column edges. */
  background-color: var(--dsw-alias-bg-base);
  background-image:
    radial-gradient(760px 420px at 50% -6%, color-mix(in srgb, var(--dsh-chat-aurora-1) 65%, transparent), transparent 72%),
    radial-gradient(620px 460px at 100% 100%, color-mix(in srgb, var(--dsh-chat-aurora-2) 60%, transparent), transparent 74%);
  background-repeat: no-repeat;
}
.dsh-chat-main[data-rail] {
  --dsh-chat-pad-left: calc(var(--dsh-chat-gutter) + var(--dsh-chat-rail-gutter));
}
.dsh-chat-scroll {
  flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
  /* Reserve the scrollbar's width on both sides, so the reading column stays
     centred and lined up with the composer whether or not it can scroll. */
  scrollbar-gutter: stable both-edges;
  padding: 28px var(--dsh-chat-pad-right) 30px var(--dsh-chat-pad-left);
  display: flex; flex-direction: column; gap: 28px;
}
.dsh-chat-scroll:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: -2px; }
/* Short transcripts sit against the composer instead of floating at the top. */
.dsh-chat-scroll > :first-child { margin-top: auto; }
.dsh-chat-msg {
  position: relative; display: flex; align-items: flex-start; gap: 12px;
  width: 100%; max-width: var(--dsh-chat-column-max); margin-inline: auto; box-sizing: border-box;
}
/* Only the latest exchange (the two rows nearest the bottom) animates on a
   mount, so opening an older conversation does not replay the whole history. */
.dsh-chat-scroll > .dsh-chat-msg:nth-last-child(-n + 2) {
  animation: dsh-chat-enter 280ms var(--dsh-chat-ease-out) both;
}
@keyframes dsh-chat-enter {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}
.dsh-chat-msg-user { justify-content: flex-end; }
/* A keyboard stop of its own: the row shows its actions and a quiet marker. */
.dsh-chat-msg:focus, .dsh-chat-msg:focus-visible { outline: none; }
.dsh-chat-msg:focus-visible::before {
  content: ''; position: absolute; left: -10px; top: 2px; bottom: 2px; width: 2px;
  border-radius: 2px; background: var(--dsh-chat-accent);
}
.dsh-chat-avatar {
  position: relative; display: grid; place-items: center; width: 26px; height: 26px; flex: none;
  margin-top: 2px; border-radius: 9px;
  background: linear-gradient(145deg, var(--dsh-chat-accent-soft), var(--dsh-chat-accent-2-soft));
  color: var(--dsh-chat-accent-text);
  box-shadow: inset 0 0 0 1px var(--dsh-chat-accent-line);
}
.dsh-chat-msg[data-streaming] .dsh-chat-avatar::after {
  content: ''; position: absolute; inset: -1px; border-radius: 10px;
  border: 1px solid var(--dsh-chat-accent-line); pointer-events: none;
  animation: dsh-chat-avatar-ping 2.4s var(--dsh-chat-ease-out) infinite;
}
@keyframes dsh-chat-avatar-ping {
  0% { opacity: 0.6; transform: scale(1); }
  70%, 100% { opacity: 0; transform: scale(1.42); }
}
.dsh-chat-msg-main { position: relative; display: flex; flex-direction: column; gap: 8px; flex: 1 1 auto; min-width: 0; }
.dsh-chat-msg-user .dsh-chat-msg-main { flex: 0 1 auto; align-items: flex-end; max-width: 82%; }
.dsh-chat-bubble {
  max-width: 100%; padding: 10px 15px; border-radius: 18px 18px 6px 18px;
  border: 1px solid color-mix(in srgb, var(--dsh-chat-accent) 15%, transparent);
  background: linear-gradient(135deg, color-mix(in srgb, var(--dsh-chat-accent) 10%, transparent),
    color-mix(in srgb, var(--dsh-chat-accent-2) 9%, transparent));
  color: var(--dsw-alias-label-primary);
  line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere;
}
.dsh-chat-bubble-files { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.dsh-chat-bubble .dsh-chat-chip { background: color-mix(in srgb, var(--dsw-alias-bg-base) 65%, transparent); }
.dsh-chat-answer {
  display: flex; flex-direction: column; gap: 8px; font-size: 15px; line-height: 1.78;
  letter-spacing: 0.003em; overflow-wrap: anywhere; text-wrap: pretty;
}
.dsh-chat-typing, .dsh-chat-stopped { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-chat-typing { display: inline-flex; align-items: center; gap: 8px; }
.dsh-chat-typing::before {
  content: ''; width: 6px; height: 6px; border-radius: 50%; background: var(--dsh-chat-accent);
  animation: dsh-chat-typing-breathe 1.3s ease-in-out infinite;
}
@keyframes dsh-chat-typing-breathe {
  0%, 100% { opacity: 0.35; transform: scale(0.82); }
  50% { opacity: 1; transform: scale(1); }
}
/* A reply saved with leaked tool markup: the raw block is hidden and the
   reader gets one action that asks again, instead of a blank assistant turn. */
.dsh-chat-leaked-tool {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
  padding: 8px 10px; border-radius: 10px;
  background: var(--dsh-chat-surface); color: var(--dsw-alias-label-secondary);
  font-size: 12.5px; line-height: 1.5;
}
.dsh-chat-leaked-text { flex: 1 1 200px; min-width: 0; }
.dsh-chat-leaked-retry {
  flex: none; height: 24px; padding: 0 10px; border: 0; border-radius: 6px;
  background: var(--dsh-chat-action-bg); color: var(--dsh-chat-on-accent);
  font: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
  transition: filter 160ms var(--dsh-chat-ease), transform 160ms var(--dsh-chat-ease-out);
}
.dsh-chat-leaked-retry:hover { filter: brightness(1.06); }
.dsh-chat-leaked-retry:active { transform: scale(0.96); }
.dsh-chat-leaked-retry:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }
.dsh-chat-msg-actions {
  position: absolute; bottom: -23px; left: 0; display: flex; align-items: center; gap: 2px;
  opacity: 0; pointer-events: none; transform: translateY(3px);
  transition: opacity 160ms var(--dsh-chat-ease), transform 220ms var(--dsh-chat-ease-out);
}
.dsh-chat-msg-user .dsh-chat-msg-actions { left: auto; right: 0; }
.dsh-chat-msg:hover .dsh-chat-msg-actions,
.dsh-chat-msg:focus-visible .dsh-chat-msg-actions,
.dsh-chat-msg:has(:focus-visible) .dsh-chat-msg-actions {
  opacity: 1; pointer-events: auto; transform: none;
}
/* An edited question always shows its version switcher; it is the only way
   back to the earlier question and reply. */
.dsh-chat-msg[data-versioned] .dsh-chat-msg-actions { opacity: 1; pointer-events: auto; transform: none; }
.dsh-chat-msg-actions .dsh-chat-icon-btn { width: 24px; height: 24px; }
@media (hover: none) {
  .dsh-chat-msg-actions { opacity: 1; pointer-events: auto; transform: none; }
}
.dsh-chat-versions { display: inline-flex; align-items: center; gap: 1px; color: var(--dsw-alias-label-secondary); }
.dsh-chat-versions .dsh-chat-version-btn { width: 24px; height: 24px; color: var(--dsw-alias-label-secondary); }
.dsh-chat-versions .dsh-chat-version-btn:hover:not(:disabled) { color: var(--dsw-alias-label-primary); }
.dsh-chat-versions .dsh-chat-version-btn:disabled { opacity: 0.3; cursor: default; background: transparent; color: var(--dsw-alias-label-tertiary); }
.dsh-chat-versions-count {
  min-width: 26px; text-align: center;
  font-size: 12px; font-variant-numeric: tabular-nums; line-height: 1;
}
.dsh-chat-version-glyph { display: block; }
.dsh-chat-version-glyph[data-direction="previous"] { transform: scaleX(-1); }

/* ---- turn rail --------------------------------------------------------- */
/* The rail sits in a dedicated gutter on the left of the transcript. When it is
   present (.dsh-chat-main[data-rail]) the scroll area and composer reserve that
   gutter, so the ticks never cover the reading column and the composer keeps the
   same edges as the transcript; the rail itself stays present from the second
   turn on at every width. Only the ladder itself takes pointer events — the rest
   of the 28px column stays transparent to selection and the wheel. */
.dsh-chat-conversation {
  flex: 1 1 auto; min-width: 0; min-height: 0;
  display: flex; position: relative;
  /* The preview sizes itself against this box (see .dsh-chat-turn-preview). */
  container-type: inline-size;
}
.dsh-chat-conversation > .dsh-chat-scroll { flex: 1 1 auto; min-width: 0; }
.dsh-chat-turns {
  position: absolute; top: 0; left: 10px; bottom: 0; width: 28px; z-index: 8;
  display: flex; align-items: center; justify-content: center;
  padding: 16px 0; box-sizing: border-box; pointer-events: none;
}
/* Fixed 10px pitch, exactly like the conversation view's rail: marks never
   compress. A ladder taller than the rail scrolls inside this frame. */
.dsh-chat-turns-frame {
  position: relative; width: 100%; max-height: min(100%, 420px);
  padding: 6px 0; box-sizing: border-box;
  overflow-y: auto; overscroll-behavior: contain;
  scrollbar-width: none; pointer-events: auto;
}
.dsh-chat-turns-frame::-webkit-scrollbar { display: none; }
.dsh-chat-turns-frame[data-fade="top"] {
  mask-image: linear-gradient(to bottom, transparent 0, #000 18px);
}
.dsh-chat-turns-frame[data-fade="bottom"] {
  mask-image: linear-gradient(to bottom, #000 calc(100% - 18px), transparent 100%);
}
.dsh-chat-turns-frame[data-fade="both"] {
  mask-image: linear-gradient(to bottom, transparent 0, #000 18px, #000 calc(100% - 18px), transparent 100%);
}
.dsh-chat-turns-marks { display: flex; flex-direction: column; }
.dsh-chat-turn {
  /* 20px tall with its margins pulled back, so the pitch stays 10px while
     each tick is a target a pointer can actually hit. */
  flex: none; position: relative; width: 28px; height: 20px; margin: -5px 0;
  padding: 0; border: 0; border-radius: 8px; background: transparent; cursor: pointer;
}
.dsh-chat-turn::before {
  content: ''; position: absolute; top: 50%; left: 4px;
  width: 20px; height: 2px; border-radius: 2px;
  /* The same resting ink as the conversation view's rail (border-l4). */
  background: var(--dsw-alias-border-l4, var(--dsh-chat-hairline));
  transform: translateY(-50%) scaleX(0.6); transform-origin: left center;
  transition: transform 180ms var(--dsh-chat-ease-out), background-color 160ms var(--dsh-chat-ease);
}
.dsh-chat-turn[data-preview]::before {
  transform: translateY(-50%) scaleX(0.9);
  background: var(--dsh-chat-accent-text);
}
.dsh-chat-turn[data-active]::before {
  transform: translateY(-50%) scaleX(1);
  background: var(--dsw-alias-label-primary);
}
.dsh-chat-turn:focus-visible { outline: none; }
.dsh-chat-turn:focus-visible::before {
  transform: translateY(-50%) scaleX(1);
  background: var(--dsh-chat-accent);
}
.dsh-chat-turn:focus-visible::after {
  content: ''; position: absolute; top: 50%; left: 2px;
  width: 24px; height: 10px; margin-top: -5px; border-radius: 6px;
  outline: 1px solid var(--dsh-chat-accent);
}
.dsh-chat-turn-preview {
  position: absolute; left: calc(100% + 10px); z-index: 12;
  top: 0; transform: translateY(calc(var(--dsh-chat-preview-y, 0px) - 50%));
  width: 280px; width: min(300px, calc(100cqw - 120px));
  box-sizing: border-box; padding: 10px 13px;
  display: flex; flex-direction: column; gap: 3px;
  border: 1px solid var(--dsh-chat-hairline); border-radius: 14px;
  background: var(--dsh-chat-panel); box-shadow: var(--dsh-chat-shadow);
  color: var(--dsw-alias-label-primary); pointer-events: none;
  animation: dsh-chat-turn-preview-in 180ms var(--dsh-chat-ease-out);
  /* It rides the rail with a transform, so scrubbing it never re-lays-out. */
  transition: transform 170ms var(--dsh-chat-ease-out);
}
@keyframes dsh-chat-turn-preview-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
.dsh-chat-turn-preview-index {
  font-size: 11px; font-weight: 600; letter-spacing: 0.04em;
  color: var(--dsh-chat-accent-text);
}
.dsh-chat-turn-preview-prompt {
  display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
  font-size: 13px; line-height: 1.55; overflow-wrap: anywhere;
}
/* Touch needs a target tall enough to hit; the pitch grows with it. */
@media (pointer: coarse) {
  .dsh-chat-turn { height: 24px; margin: 0; }
}

/* ---- disclosures, reasoning, sources ----------------------------------- */
.dsh-chat-disclosure {
  display: inline-flex; align-items: center; gap: 6px; align-self: flex-start;
  margin-left: -7px; padding: 4px 7px; border: 0; border-radius: 8px;
  background: transparent; color: var(--dsw-alias-label-tertiary);
  font: inherit; font-size: 12.5px; line-height: 1.5; text-align: left; cursor: pointer;
  transition: background 160ms var(--dsh-chat-ease), color 160ms var(--dsh-chat-ease);
}
.dsh-chat-disclosure:hover { background: var(--dsh-chat-surface); color: var(--dsw-alias-label-secondary); }
.dsh-chat-disclosure:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }
.dsh-chat-disclosure-glyph { flex: none; transition: transform 200ms var(--dsh-chat-ease-out); }
.dsh-chat-disclosure-glyph[data-open] { transform: rotate(90deg); }
.dsh-chat-reasoning { display: flex; flex-direction: column; gap: 8px; max-width: 100%; }
.dsh-chat-reasoning-toggle { align-self: stretch; max-width: 100%; min-width: 0; }
.dsh-chat-reasoning-toggle .dsh-chat-glyph { flex: none; color: var(--dsh-chat-accent-text); }
.dsh-chat-reasoning-title { flex: none; font-weight: 500; color: var(--dsw-alias-label-secondary); }
.dsh-chat-reasoning[data-running] .dsh-chat-reasoning-title { color: var(--dsh-chat-accent-text); }
.dsh-chat-reasoning-summary {
  flex: 1 1 auto; min-width: 0; overflow: hidden;
  color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.55;
  white-space: nowrap; text-overflow: ellipsis;
}
.dsh-chat-reasoning-summary-text { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dsh-chat-reasoning-summary[data-streaming] {
  mask-image: linear-gradient(to right, #000 calc(100% - 36px), transparent);
  animation: dsh-chat-think-breathe 2.2s ease-in-out infinite;
}
@keyframes dsh-chat-think-breathe {
  0%, 100% { opacity: 0.72; }
  50% { opacity: 1; }
}
.dsh-chat-reasoning-body {
  padding: 12px 14px; border-radius: 14px; background: var(--dsh-chat-surface);
  border: 1px solid var(--dsh-chat-hairline-soft);
  color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.8;
  white-space: pre-wrap; overflow-wrap: anywhere;
  animation: dsh-chat-reveal 200ms var(--dsh-chat-ease-out) both;
}
.dsh-chat-sources {
  display: flex; flex-direction: column; gap: 6px; padding: 5px 7px 6px;
  border: 1px solid var(--dsh-chat-hairline-soft); border-radius: 14px;
  background: var(--dsh-chat-surface);
  transition: border-color 180ms var(--dsh-chat-ease), background 180ms var(--dsh-chat-ease);
}
.dsh-chat-sources:hover { border-color: var(--dsh-chat-hairline); }
.dsh-chat-sources[data-streaming] {
  border-color: var(--dsh-chat-accent-line);
  background: color-mix(in srgb, var(--dsh-chat-accent) 3%, var(--dsh-chat-surface));
}
.dsh-chat-sources .dsh-chat-disclosure {
  margin-left: 0; padding-left: 6px; padding-right: 6px; color: var(--dsw-alias-label-secondary);
}
.dsh-chat-sources-toggle { align-self: stretch; max-width: 100%; min-width: 0; gap: 6px; }
.dsh-chat-sources-toggle .dsh-chat-glyph { flex: none; }
.dsh-chat-sources-title { flex: none; font-weight: 500; }
.dsh-chat-sources-cited {
  flex: none; padding: 0 6px; border-radius: 999px;
  background: var(--dsh-chat-accent-soft); color: var(--dsh-chat-accent-text);
  font-size: 11.5px; font-weight: 600; line-height: 18px;
}
.dsh-chat-sources-meta {
  margin-left: auto; min-width: 0; max-width: 100%;
  color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5;
  text-align: right; overflow-wrap: anywhere;
}
.dsh-chat-sources[data-streaming] .dsh-chat-sources-toggle .dsh-chat-glyph { color: var(--dsh-chat-accent-text); }
.dsh-chat-source-queries {
  display: flex; flex-wrap: wrap; gap: 4px 8px; padding: 1px 6px 2px;
  font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary);
  animation: dsh-chat-reveal 200ms var(--dsh-chat-ease-out) both;
}
.dsh-chat-source-queries-label { font-weight: 600; flex: none; }
.dsh-chat-source-queries-list { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
.dsh-chat-chip-query {
  max-width: 100%; height: auto; padding: 2px 8px; box-sizing: border-box;
  font-size: 11.5px; line-height: 1.5; overflow: hidden;
  white-space: nowrap; text-overflow: ellipsis;
}
.dsh-chat-source-list {
  list-style: none; margin: 0; padding: 3px 6px 7px; display: flex; flex-direction: column; gap: 10px;
  animation: dsh-chat-reveal 200ms var(--dsh-chat-ease-out) both;
}
.dsh-chat-source-item { display: grid; grid-template-columns: 18px minmax(0, 1fr); column-gap: 8px; row-gap: 2px; align-items: start; }
.dsh-chat-source-index {
  display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 6px;
  background: var(--dsh-chat-accent-soft); color: var(--dsh-chat-accent-text);
  font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums;
}
.dsh-chat-source-item[data-cited] .dsh-chat-source-index {
  background: var(--dsh-chat-action-bg);
  color: var(--dsh-chat-on-accent);
}
.dsh-chat-source-link {
  color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 1.5;
  font-weight: 500; text-decoration: none; overflow-wrap: anywhere;
}
.dsh-chat-source-link:hover { color: var(--dsh-chat-accent-text); text-decoration: underline; text-underline-offset: 3px; }
.dsh-chat-source-meta {
  grid-column: 2; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px;
  color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5;
}
.dsh-chat-source-host { font-weight: 500; }
.dsh-chat-source-badge {
  padding: 0 5px; border-radius: 999px; font-size: 11.5px; font-weight: 600; line-height: 17px;
  background: var(--dsh-chat-accent-soft); color: var(--dsh-chat-accent-text);
}
.dsh-chat-source-snippet { grid-column: 2; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.6; }

/* ---- status ------------------------------------------------------------ */
.dsh-chat-search-status {
  display: flex; align-items: center; flex-wrap: wrap; gap: 6px 7px; min-width: 0;
  font-size: 12.5px; color: var(--dsw-alias-label-secondary);
}
.dsh-chat-search-status[data-empty] {
  position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;
  overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0;
}
.dsh-chat-search-text { min-width: 0; overflow-wrap: anywhere; }
.dsh-chat-search-chips { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
.dsh-chat-search-chip {
  max-width: 220px; padding: 1px 7px; border-radius: 999px;
  background: var(--dsh-chat-surface); color: var(--dsw-alias-label-secondary);
  border: 1px solid var(--dsh-chat-hairline-soft);
  font-size: 11.5px; line-height: 1.55;
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.dsh-chat-search-status[data-tone="error"] { color: var(--dsw-alias-state-error-primary); }
.dsh-chat-search-status[data-tone="done"] .dsh-chat-search-text { color: var(--dsw-alias-label-secondary); }
.dsh-chat-search-dot {
  position: relative; width: 6px; height: 6px; flex: none; border-radius: 50%;
  background: var(--dsh-chat-accent); animation: dsh-chat-search-pulse 1.15s ease-in-out infinite;
}
.dsh-chat-search-dot::after {
  content: ''; position: absolute; inset: -3px; border-radius: 50%;
  background: var(--dsh-chat-accent); opacity: 0.2;
  animation: dsh-chat-search-halo 1.6s var(--dsh-chat-ease-out) infinite;
}
.dsh-chat-search-status[data-tone="done"] .dsh-chat-search-dot { animation: none; }
.dsh-chat-search-status[data-tone="done"] .dsh-chat-search-dot::after { display: none; }
.dsh-chat-search-status[data-tone="error"] .dsh-chat-search-dot {
  background: var(--dsw-alias-state-error-primary); animation: none;
}
.dsh-chat-search-status[data-tone="error"] .dsh-chat-search-dot::after { display: none; }
@keyframes dsh-chat-search-pulse {
  0%, 100% { opacity: 0.45; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1); }
}
@keyframes dsh-chat-search-halo {
  0% { opacity: 0.32; transform: scale(0.55); }
  70%, 100% { opacity: 0; transform: scale(1.7); }
}
.dsh-chat-notice {
  font-size: 12px; line-height: 1.5;
  color: color-mix(in srgb, var(--dsw-alias-state-warn-label, #dd8629) 60%, var(--dsw-alias-label-primary));
}
.dsh-chat-notices {
  display: flex; align-items: flex-start; gap: 8px;
  padding: 7px 8px 7px 11px; border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-label, #dd8629) 26%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-label, #dd8629) 7%, transparent);
  animation: dsh-chat-reveal 180ms var(--dsh-chat-ease-out) both;
}
.dsh-chat-notices .dsh-chat-notice { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
.dsh-chat-notice-lines { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dsh-chat-notice-close {
  flex: none; display: inline-grid; place-items: center; width: 24px; height: 24px; margin: -3px -3px -3px 0; padding: 0;
  border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
  transition: background 150ms var(--dsh-chat-ease), color 150ms var(--dsh-chat-ease);
}
.dsh-chat-notice-close:hover { background: var(--dsh-chat-surface-strong); color: var(--dsw-alias-label-primary); }
.dsh-chat-notice-close:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }
.dsh-chat-notice-inline { color: var(--dsw-alias-label-secondary); }
.dsh-chat-error {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
  padding: 9px 11px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 18%, transparent);
  border-radius: 12px; font-size: 12.5px; line-height: 1.55;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
  color: var(--dsw-alias-state-error-primary);
}
.dsh-chat-error-retry {
  margin-left: auto; padding: 2px 8px; border: 0; border-radius: 6px;
  background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer;
}
.dsh-chat-error-retry:hover { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent); }
.dsh-chat-error-retry:focus-visible { outline: 2px solid var(--dsw-alias-state-error-primary); outline-offset: 1px; }

/* ---- empty state ------------------------------------------------------- */
/* Follow DSH's own New Session hero composition: the 34×25 fish shares the
   headline line and only wraps above the title when the page is too narrow.
   The Chat greeting uses a slightly larger 28/36 wt500 setting. */
.dsh-chat-empty {
  position: relative; isolation: isolate;
  display: flex; align-items: center; justify-content: center;
  margin: auto; padding: 48px 24px; text-align: center;
  width: 100%; max-width: var(--dsh-chat-column-max); box-sizing: border-box;
  animation: dsh-chat-enter 360ms var(--dsh-chat-ease-out) both;
}
.dsh-chat-empty::before {
  content: ''; position: absolute; left: 50%; top: 50%; z-index: -1;
  width: min(560px, 100%); aspect-ratio: 1.45; border-radius: 50%;
  background: radial-gradient(closest-side, color-mix(in srgb, var(--dsh-chat-aurora-1) 78%, transparent),
    color-mix(in srgb, var(--dsh-chat-aurora-2) 68%, transparent) 42%, transparent 74%);
  transform: translate(-50%, -50%); pointer-events: none;
  animation: dsh-chat-halo-in 600ms var(--dsh-chat-ease-out) both;
}
@keyframes dsh-chat-halo-in {
  from { opacity: 0; transform: translate(-50%, -50%) scale(0.92); }
  to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}
.dsh-chat-empty-headline {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center;
  column-gap: 12px; row-gap: 12px;
  color: var(--dsw-alias-label-primary);
}
.dsh-chat-empty-headline .dsh-chat-whale { color: var(--dsw-alias-label-primary); }
.dsh-chat-empty-title {
  margin: 0; font-size: 28px; line-height: 36px; font-weight: 500;
  letter-spacing: 0.004em; text-wrap: balance;
}

/* ---- composer ---------------------------------------------------------- */
.dsh-chat-composer {
  /* The reading column plus the same left/right gutters the transcript uses,
     so the composer card and the transcript share both edges at every width. */
  flex: none; width: 100%;
  max-width: calc(var(--dsh-chat-column-max) + var(--dsh-chat-pad-left) + var(--dsh-chat-pad-right));
  margin: 0 auto;
  padding: 8px var(--dsh-chat-pad-right) 14px var(--dsh-chat-pad-left);
  display: flex; flex-direction: column; gap: 8px; box-sizing: border-box;
}
.dsh-chat-composer-card {
  display: flex; flex-direction: column; padding: 13px 14px 10px;
  border: 1px solid var(--dsh-chat-hairline); border-radius: var(--dsh-chat-radius-xl);
  background: var(--dsh-chat-panel);
  box-shadow: var(--dsh-chat-shadow-soft);
  transition: border-color 180ms var(--dsh-chat-ease), box-shadow 220ms var(--dsh-chat-ease),
    transform 240ms var(--dsh-chat-ease-out), background 180ms var(--dsh-chat-ease);
}
.dsh-chat-composer-card:focus-within {
  border-color: var(--dsh-chat-accent);
  box-shadow: 0 0 0 1.5px var(--dsh-chat-accent), var(--dsh-chat-shadow-soft);
  transform: translateY(-1px);
}
/* Files are being dragged over the composer. */
.dsh-chat-composer-card[data-drag] {
  border-color: var(--dsh-chat-accent);
  background: color-mix(in srgb, var(--dsh-chat-accent) 5%, var(--dsh-chat-panel));
  box-shadow: 0 0 0 2px var(--dsh-chat-accent-line), var(--dsh-chat-shadow-soft);
}
.dsh-chat-input {
  display: block; width: 100%; box-sizing: border-box;
  min-height: 28px; max-height: min(260px, 34vh); padding: 2px 6px 0; overflow-y: auto;
  resize: none; border: 0; outline: 0; background: transparent;
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 15px; line-height: 1.65;
  field-sizing: content;
  transition: color 160ms var(--dsh-chat-ease);
}
.dsh-chat-input::placeholder { color: var(--dsw-alias-label-tertiary); }
.dsh-chat-composer-bar { --dsh-chat-control: 32px; display: flex; align-items: center; gap: 8px; margin-top: 7px; min-height: 32px; }
.dsh-chat-tools { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; min-width: 0; }
.dsh-chat-input-actions { margin-left: auto; display: flex; align-items: center; gap: 6px; }
.dsh-chat-file-input { display: none; }
.dsh-chat-send {
  display: inline-grid; place-items: center; width: var(--dsh-chat-control, 32px); height: var(--dsh-chat-control, 32px); flex: none;
  padding: 0; border: 0; border-radius: 50%;
  background-image: var(--dsh-chat-action-bg);
  background-size: 160% 160%; background-position: 0% 50%;
  color: var(--dsh-chat-on-accent); cursor: pointer;
  box-shadow: 0 3px 10px color-mix(in srgb, var(--dsh-chat-accent) 26%, transparent);
  transition: background-position 360ms var(--dsh-chat-ease), transform 180ms var(--dsh-chat-ease-out),
    box-shadow 200ms var(--dsh-chat-ease), opacity 160ms var(--dsh-chat-ease);
}
.dsh-chat-send:hover:not(:disabled) {
  background-position: 100% 50%; transform: translateY(-1px) scale(1.035);
  box-shadow: 0 5px 16px color-mix(in srgb, var(--dsh-chat-accent) 34%, transparent);
}
.dsh-chat-send:active:not(:disabled) { transform: translateY(0) scale(0.94); }
.dsh-chat-send:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 2px; }
.dsh-chat-send:disabled { opacity: 0.32; cursor: default; }
.dsh-chat-send-stop {
  background-image: none; background-color: var(--dsh-chat-accent-soft);
  color: var(--dsh-chat-accent-text); box-shadow: inset 0 0 0 1px var(--dsh-chat-accent-line);
}
.dsh-chat-send-stop:hover:not(:disabled) {
  background-color: var(--dsh-chat-accent-line); background-position: 0 50%;
  color: var(--dsh-chat-accent-text); box-shadow: inset 0 0 0 1px var(--dsh-chat-accent-line);
  transform: none;
}
.dsh-chat-send-wrap { display: inline-flex; flex: none; }
.dsh-chat-attach { width: var(--dsh-chat-control, 32px); height: var(--dsh-chat-control, 32px); border-radius: 50%; }
.dsh-chat-attach:hover { background: var(--dsh-chat-accent-soft); color: var(--dsh-chat-accent); }
.dsh-chat-attach[data-reading] { color: var(--dsh-chat-accent-text); background: var(--dsh-chat-accent-soft); }
.dsh-chat-attach[data-reading] .dsh-chat-glyph { animation: dsh-chat-think-breathe 1.1s ease-in-out infinite; }
.dsh-chat-draft-tokens {
  flex: none; font-size: 11.5px; line-height: 1.5; font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-secondary); white-space: nowrap;
}
.dsh-chat-draft-tokens[data-tone="warn"] { color: color-mix(in srgb, var(--dsw-alias-state-warn-label, #dd8629) 60%, var(--dsw-alias-label-primary)); }
.dsh-chat-draft-tokens[data-tone="danger"] { color: var(--dsw-alias-state-error-primary); }

/* ---- composer toggles -------------------------------------------------- */
.dsh-chat-tool {
  display: inline-flex; align-items: center; gap: 6px; height: var(--dsh-chat-control, 32px); padding: 0 9px;
  border: 1px solid transparent; border-radius: var(--dsh-chat-radius-sm); background: transparent;
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12.5px; cursor: pointer;
  transition: background 160ms var(--dsh-chat-ease), color 160ms var(--dsh-chat-ease),
    border-color 160ms var(--dsh-chat-ease), transform 160ms var(--dsh-chat-ease-out);
}
.dsh-chat-tool:hover { background: var(--dsh-chat-surface); color: var(--dsw-alias-label-primary); }
.dsh-chat-tool:active { transform: scale(0.97); }
.dsh-chat-tool:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }
.dsh-chat-tool[data-on] {
  background: var(--dsh-chat-accent-soft); border-color: var(--dsh-chat-accent-line);
  color: var(--dsh-chat-accent-text);
}
.dsh-chat-tool[data-on]:hover {
  background: color-mix(in srgb, var(--dsh-chat-accent) 14%, transparent);
  border-color: var(--dsh-chat-accent-line); color: var(--dsh-chat-accent-text);
}
.dsh-chat-tool .dsh-chat-glyph { transition: transform 200ms var(--dsh-chat-ease-out); }
.dsh-chat-tool:hover .dsh-chat-glyph { transform: scale(1.07); }
.dsh-chat-effort-control { position: relative; display: inline-flex; }
.dsh-chat-effort-trigger { gap: 5px; padding-right: 6px; white-space: nowrap; }
.dsh-chat-effort-trigger .dsh-chat-glyph { flex: none; opacity: 0.9; }
.dsh-chat-effort-trigger-value { font-weight: 600; color: var(--dsh-chat-accent-text); font-variant-numeric: tabular-nums; }
.dsh-chat-effort-control[data-off] .dsh-chat-effort-trigger-value { color: var(--dsw-alias-label-secondary); }
.dsh-chat-effort-popover {
  position: absolute; bottom: calc(100% + 8px); left: 0; z-index: 40;
  width: 242px; max-width: calc(100cqw - 28px); box-sizing: border-box; padding: 13px 14px;
  display: flex; flex-direction: column; gap: 11px;
  border: 1px solid var(--dsh-chat-hairline); border-radius: 16px;
  background: var(--dsh-chat-panel); box-shadow: var(--dsh-chat-shadow);
  transform-origin: bottom left;
  animation: dsh-chat-pop 200ms var(--dsh-chat-ease-out);
}
@keyframes dsh-chat-pop {
  from { opacity: 0; transform: translateY(6px) scale(0.97); }
  to { opacity: 1; transform: none; }
}
@keyframes dsh-chat-reveal {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
}
.dsh-chat-effort-head {
  display: flex; align-items: baseline; justify-content: space-between; gap: 12px;
  padding-bottom: 9px; border-bottom: 1px solid var(--dsh-chat-hairline-soft);
}
.dsh-chat-effort-title { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.dsh-chat-effort-current { font-size: 12px; font-weight: 600; color: var(--dsh-chat-accent-text); }
.dsh-chat-effort-control[data-off] .dsh-chat-effort-current { color: var(--dsw-alias-label-secondary); }
.dsh-chat-effort-slider {
  --dsh-chat-effort-thumb: 20px;
  display: flex; flex-direction: column; gap: 2px;
}
.dsh-chat-effort-rail {
  position: relative; height: 28px; margin: 0 10px; box-sizing: border-box;
  display: flex; align-items: center; cursor: pointer; touch-action: none;
  user-select: none; -webkit-user-select: none; outline: none;
}
.dsh-chat-effort-rail:focus-visible {
  outline: 2px solid var(--dsh-chat-accent); outline-offset: 2px; border-radius: 999px;
}
.dsh-chat-effort-track {
  position: relative; width: 100%; height: 12px; border-radius: 999px; overflow: hidden;
  background: var(--dsh-chat-surface-strong);
  box-shadow: inset 0 1px 2px rgb(0 0 0 / 8%);
}
.dsh-chat-effort-fill {
  width: 100%; height: 100%;
  background: linear-gradient(90deg, var(--dsh-chat-accent), var(--dsh-chat-accent-2));
  transform: scaleX(var(--dsh-chat-effort-f, 0)); transform-origin: left center;
  transition: transform 280ms var(--dsh-chat-ease-out);
}
.dsh-chat-effort-tick {
  position: absolute; top: 50%; width: 1px; height: 5px; margin-top: -2.5px;
  transform: translateX(-50%); pointer-events: none;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent);
}
.dsh-chat-effort-tick[data-active] {
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 38%, transparent);
}
/* A zero-height box as wide as the rail: translating it by a percentage of its
   own width places the thumb without touching layout. */
.dsh-chat-effort-travel {
  position: absolute; left: 0; top: 50%; width: 100%; height: 0; pointer-events: none;
  transform: translateX(calc(var(--dsh-chat-effort-f, 0) * 100%));
  transition: transform 280ms var(--dsh-chat-ease-out);
}
.dsh-chat-effort-thumb {
  position: absolute; left: 0; top: 0; width: var(--dsh-chat-effort-thumb); height: var(--dsh-chat-effort-thumb);
  box-sizing: border-box; border: 2px solid var(--dsh-chat-accent); border-radius: 50%;
  background: var(--dsh-chat-panel);
  box-shadow: 0 2px 7px rgb(0 0 0 / 22%),
    0 0 0 3px color-mix(in srgb, var(--dsh-chat-accent) 10%, transparent);
  transform: translate(-50%, -50%);
  transition: transform 160ms var(--dsh-chat-ease-out), box-shadow 180ms var(--dsh-chat-ease);
}
.dsh-chat-effort-rail:hover .dsh-chat-effort-thumb { transform: translate(-50%, -50%) scale(1.06); }
.dsh-chat-effort-rail[data-dragging] { cursor: grabbing; }
.dsh-chat-effort-rail[data-dragging] .dsh-chat-effort-fill,
.dsh-chat-effort-rail[data-dragging] .dsh-chat-effort-travel,
.dsh-chat-effort-rail[data-dragging] .dsh-chat-effort-thumb { transition: none; }
.dsh-chat-effort-rail[data-dragging] .dsh-chat-effort-thumb {
  transform: translate(-50%, -50%) scale(1.12);
  box-shadow: 0 4px 12px rgb(0 0 0 / 28%),
    0 0 0 5px color-mix(in srgb, var(--dsh-chat-accent) 14%, transparent);
}
.dsh-chat-effort-stops { position: relative; width: 100%; height: 16px; }
.dsh-chat-effort-stop {
  position: absolute; top: 0; transform: translateX(-50%);
  max-width: 52px; overflow: hidden; text-overflow: ellipsis;
  padding: 0; border: 0; background: transparent; font: inherit; cursor: pointer;
  font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary);
  white-space: nowrap; transition: color 160ms var(--dsh-chat-ease);
}
.dsh-chat-effort-stop:hover { color: var(--dsw-alias-label-primary); }
.dsh-chat-effort-stop:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 2px; border-radius: 4px; }
.dsh-chat-effort-stop[data-active] { color: var(--dsh-chat-accent-text); font-weight: 600; }
.dsh-chat-effort-control[data-off] .dsh-chat-effort-stop[data-active] { color: var(--dsw-alias-label-secondary); }
.dsh-chat-effort-control[data-off] .dsh-chat-effort-thumb {
  border-color: var(--dsw-alias-label-tertiary);
  box-shadow: 0 2px 7px rgb(0 0 0 / 22%),
    0 0 0 3px color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent);
}

/* ---- attachments ------------------------------------------------------- */
.dsh-chat-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.dsh-chat-chip {
  display: inline-flex; align-items: center; gap: 6px; max-width: 260px; height: 28px;
  padding: 0 4px 0 9px; box-sizing: border-box;
  border: 1px solid var(--dsh-chat-hairline); border-radius: var(--dsh-chat-radius-sm);
  background: var(--dsh-chat-surface); font-size: 12px; color: var(--dsw-alias-label-secondary);
  animation: dsh-chat-reveal 180ms var(--dsh-chat-ease-out) both;
}
.dsh-chat-chip-static { height: auto; padding: 2px 9px; animation: none; }
.dsh-chat-chip-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-chat-chip-size { flex: none; color: var(--dsw-alias-label-tertiary); font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.dsh-chat-chip-remove {
  display: inline-grid; place-items: center; width: 24px; height: 24px; margin: -3px -3px -3px 0; padding: 0;
  border: 0; border-radius: 5px; background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer;
  transition: background 150ms var(--dsh-chat-ease), color 150ms var(--dsh-chat-ease);
}
.dsh-chat-chip-remove:hover { background: var(--dsh-chat-surface-strong); color: var(--dsw-alias-state-error-primary); }
.dsh-chat-chip-remove:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }

/* ---- meta line (context, tokens, cost) --------------------------------- */
.dsh-chat-meta { position: relative; display: flex; align-items: center; min-height: 24px; padding: 0 2px; }
.dsh-chat-meta-toggle {
  display: inline-flex; align-items: center; gap: 7px; max-width: 100%;
  padding: 4px 7px; margin-left: -7px; border: 0; border-radius: 8px;
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 12px; line-height: 1.5; cursor: pointer;
  transition: background 160ms var(--dsh-chat-ease), color 160ms var(--dsh-chat-ease);
}
.dsh-chat-meta-toggle:hover { background: var(--dsh-chat-surface); color: var(--dsw-alias-label-primary); }
.dsh-chat-meta-toggle:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }
.dsh-chat-meta-text { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-chat-meta-percent { font-variant-numeric: tabular-nums; }
.dsh-chat-meta-parts { 
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums;
}
.dsh-chat-meta-parts::before { content: '·'; margin-right: 6px; opacity: 0.55; }
.dsh-chat-meta-toggle .dsh-chat-chevron { opacity: 0.7; }
.dsh-chat-ring { display: block; flex: none; }
.dsh-chat-ring-track { stroke: var(--dsh-chat-hairline); }
.dsh-chat-ring-fill {
  stroke: var(--dsh-chat-accent); transform: rotate(-90deg); transform-origin: 50% 50%;
  transition: stroke-dashoffset 440ms var(--dsh-chat-ease-out), stroke 200ms var(--dsh-chat-ease);
}
.dsh-chat-ring[data-tone="warn"] .dsh-chat-ring-fill { stroke: var(--dsw-alias-state-warn-primary); }
.dsh-chat-ring[data-tone="danger"] .dsh-chat-ring-fill { stroke: var(--dsw-alias-state-error-primary); }
.dsh-chat-usage-pop {
  position: absolute; bottom: calc(100% + 8px); left: 0; z-index: 40;
  width: 272px; max-width: calc(100cqw - 28px); padding: 13px 14px;
  display: flex; flex-direction: column; gap: 11px;
  border: 1px solid var(--dsh-chat-hairline); border-radius: 16px;
  background: var(--dsh-chat-panel); box-shadow: var(--dsh-chat-shadow);
  transform-origin: bottom left;
  animation: dsh-chat-pop 200ms var(--dsh-chat-ease-out);
}
.dsh-chat-usage-head {
  display: flex; align-items: baseline; justify-content: space-between; gap: 12px;
  padding-bottom: 8px; border-bottom: 1px solid var(--dsh-chat-hairline-soft);
}
.dsh-chat-usage-title { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.dsh-chat-usage-context { font-size: 12px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.dsh-chat-usage-section { display: flex; flex-direction: column; gap: 4px; }
.dsh-chat-usage-rows { display: flex; flex-direction: column; gap: 2px; }
.dsh-chat-usage-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 2px 0; }
.dsh-chat-usage-key { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-chat-usage-value {
  font-size: 12px; color: var(--dsw-alias-label-primary); font-weight: 500;
  font-variant-numeric: tabular-nums; text-align: right;
}

/* ---- model picker ------------------------------------------------------ */
.dsh-chat-picker { position: relative; display: inline-flex; min-width: 0; }
.dsh-chat-picker-trigger {
  display: inline-flex; align-items: center; gap: 6px; max-width: 220px; height: 32px;
  padding: 0 11px; border: 1px solid var(--dsh-chat-hairline); border-radius: 10px;
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 13px; cursor: pointer;
  transition: background 160ms var(--dsh-chat-ease), border-color 160ms var(--dsh-chat-ease),
    color 160ms var(--dsh-chat-ease), transform 160ms var(--dsh-chat-ease-out);
}
.dsh-chat-picker-trigger:hover {
  background: var(--dsh-chat-surface); border-color: var(--dsh-chat-hairline);
  color: var(--dsw-alias-label-primary);
}
.dsh-chat-picker-trigger[aria-expanded="true"] {
  border-color: var(--dsh-chat-accent-line);
  background: linear-gradient(135deg, var(--dsh-chat-accent-soft), var(--dsh-chat-accent-2-soft));
  color: var(--dsh-chat-accent-text);
}
.dsh-chat-picker-trigger:active { transform: scale(0.98); }
.dsh-chat-picker-trigger:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 2px; }
.dsh-chat-picker-value { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-chat-chevron { flex: none; color: var(--dsw-alias-label-tertiary); transition: transform 150ms var(--dsh-chat-ease); }
.dsh-chat-chevron[data-open] { transform: rotate(180deg); }
.dsh-chat-picker-menu {
  position: absolute; top: calc(100% + 6px); right: 0; z-index: 50;
  min-width: 236px; max-width: min(340px, calc(100cqw - 28px)); max-height: 320px; overflow-y: auto;
  padding: 7px; border: 1px solid var(--dsh-chat-hairline); border-radius: 16px;
  background: var(--dsh-chat-panel); box-shadow: var(--dsh-chat-shadow);
  transform-origin: top right;
  animation: dsh-chat-pop 180ms var(--dsh-chat-ease-out);
}
.dsh-chat-picker-group + .dsh-chat-picker-group {
  margin-top: 4px; padding-top: 4px; border-top: 1px solid var(--dsh-chat-hairline-soft);
}
.dsh-chat-picker-group-label {
  display: flex; align-items: center; gap: 5px;
  padding: 5px 10px 4px; font-size: 11px; letter-spacing: 0.04em; color: var(--dsw-alias-label-secondary);
}
.dsh-chat-picker-mark { flex: none; color: var(--dsh-chat-accent); }
.dsh-chat-picker-group-label .dsh-chat-picker-mark { color: var(--dsw-alias-label-tertiary); }
.dsh-chat-picker-option {
  display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 9px;
  font-size: 13px; line-height: 1.4; cursor: pointer; color: var(--dsw-alias-label-primary);
  transition: background 140ms var(--dsh-chat-ease), color 140ms var(--dsh-chat-ease);
}
.dsh-chat-picker-option[data-active] {
  background: var(--dsh-chat-surface-strong);
  box-shadow: inset 2px 0 0 var(--dsh-chat-accent);
}
.dsh-chat-picker-option[data-selected] { color: var(--dsh-chat-accent-text); font-weight: 600; }
.dsh-chat-picker-option[data-active][data-selected] {
  background: var(--dsh-chat-accent-soft);
  box-shadow: inset 2px 0 0 var(--dsh-chat-accent);
}
.dsh-chat-picker-option-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-chat-check { flex: none; color: var(--dsh-chat-accent-text); }

/* ---- inline editor ----------------------------------------------------- */
.dsh-chat-editor {
  width: 100%; box-sizing: border-box;
  display: flex; flex-direction: column; gap: 8px; padding: 11px 13px;
  border: 1px solid var(--dsh-chat-accent-line); border-radius: 18px 18px 6px 18px;
  background: linear-gradient(135deg, var(--dsh-chat-accent-soft), var(--dsh-chat-accent-2-soft));
  animation: dsh-chat-pop 180ms var(--dsh-chat-ease-out);
}
.dsh-chat-editor-input {
  width: 100%; min-height: 58px; max-height: 320px; resize: vertical;
  border: 0; outline: 0; background: transparent;
  color: var(--dsw-alias-label-primary); font: inherit; font-size: 15px; line-height: 1.7;
}
.dsh-chat-editor-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dsh-chat-editor-hint { flex: 1 1 140px; min-width: 0; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.dsh-chat-editor-ghost {
  height: 28px; padding: 0 10px; border: 0; border-radius: 8px;
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 12px; cursor: pointer;
  transition: background 150ms var(--dsh-chat-ease), color 150ms var(--dsh-chat-ease);
}
.dsh-chat-editor-ghost:hover { background: var(--dsh-chat-surface-strong); color: var(--dsw-alias-label-primary); }
.dsh-chat-editor-ghost:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }
.dsh-chat-editor-save {
  height: 28px; padding: 0 12px; border: 0; border-radius: 8px;
  background: var(--dsh-chat-action-bg);
  color: var(--dsh-chat-on-accent);
  font: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
  transition: transform 160ms var(--dsh-chat-ease-out), filter 160ms var(--dsh-chat-ease);
}
.dsh-chat-editor-save:hover:not(:disabled) { filter: brightness(1.05); transform: translateY(-1px); }
.dsh-chat-editor-save:active:not(:disabled) { transform: scale(0.96); }
.dsh-chat-editor-save:disabled { opacity: 0.4; cursor: default; }
.dsh-chat-editor-save:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }

/* ---- markdown ---------------------------------------------------------- */
.dsh-chat-md-p { margin: 0 0 12px; }
.dsh-chat-md-p:last-child { margin-bottom: 0; }
.dsh-chat-md-heading {
  margin: 20px 0 9px; font-weight: 600; line-height: 1.4; letter-spacing: -0.008em;
  text-wrap: balance;
}
.dsh-chat-md-heading:first-child { margin-top: 0; }
h1.dsh-chat-md-heading { font-size: 22px; }
h2.dsh-chat-md-heading { font-size: 19px; }
h3.dsh-chat-md-heading { font-size: 17px; }
h4.dsh-chat-md-heading, h5.dsh-chat-md-heading, h6.dsh-chat-md-heading { font-size: 15px; }
.dsh-chat-md-rule { margin: 20px 0; border: 0; border-top: 1px solid var(--dsh-chat-hairline-soft); }
.dsh-chat-md-quote {
  margin: 12px 0; padding: 2px 0 2px 14px;
  border-left: 3px solid var(--dsh-chat-accent-line); color: var(--dsw-alias-label-secondary);
}
.dsh-chat-md-list { margin: 5px 0 12px; padding-left: 23px; display: flex; flex-direction: column; gap: 5px; }
.dsh-chat-md-li { margin: 0; }
.dsh-chat-md-code {
  padding: 2px 6px; border-radius: var(--dsh-chat-radius-xs);
  background: var(--dsw-alias-markdown-inline-code, var(--dsh-chat-surface-strong));
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 0.88em; letter-spacing: 0;
}
.dsh-chat-md-link { color: var(--dsw-alias-link, var(--dsh-chat-accent-text)); text-decoration: none; text-underline-offset: 3px; }
.dsh-chat-md-link:hover { color: var(--dsh-chat-accent-text); text-decoration: underline; }
.dsh-chat-md-tablewrap {
  margin: 12px 0 16px; overflow-x: auto;
  border: 1px solid var(--dsh-chat-hairline); border-radius: var(--dsh-chat-radius-md);
}
.dsh-chat-md-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.dsh-chat-md-table th, .dsh-chat-md-table td {
  padding: 9px 13px; text-align: left; border-bottom: 1px solid var(--dsh-chat-hairline-soft);
}
.dsh-chat-md-table th { background: var(--dsh-chat-surface); font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dsh-chat-md-table tr:last-child td { border-bottom: 0; }
.dsh-chat-code {
  margin: 12px 0 16px; border: 1px solid var(--dsh-chat-hairline); border-radius: var(--dsh-chat-radius-md);
  overflow: hidden; background: var(--dsw-alias-markdown-code-block, var(--dsh-chat-surface));
}
.dsh-chat-code-head {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 7px 13px; border-bottom: 1px solid var(--dsh-chat-hairline-soft);
  background: var(--dsw-alias-markdown-code-block-banner, transparent);
  font-size: 11.5px; letter-spacing: 0.03em; color: var(--dsw-alias-label-secondary);
}
.dsh-chat-code-lang { text-transform: lowercase; }
.dsh-chat-code-tools { display: inline-flex; align-items: center; gap: 2px; }
.dsh-chat-code-copy, .dsh-chat-code-wrap {
  display: inline-grid; place-items: center; width: 24px; height: 24px; padding: 0;
  border: 0; border-radius: 7px; background: transparent;
  color: var(--dsw-alias-label-tertiary); cursor: pointer;
  transition: background 150ms var(--dsh-chat-ease), color 150ms var(--dsh-chat-ease);
}
.dsh-chat-code-copy:hover, .dsh-chat-code-wrap:hover { background: var(--dsh-chat-surface-strong); color: var(--dsh-chat-accent-text); }
.dsh-chat-code-wrap[aria-pressed="true"] { background: var(--dsh-chat-surface-strong); color: var(--dsw-alias-label-primary); }
.dsh-chat-code-copy:focus-visible, .dsh-chat-code-wrap:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }
.dsh-chat-code-pre {
  margin: 0; padding: 13px 15px; overflow-x: auto;
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12.5px; line-height: 1.7; letter-spacing: 0;
}
/* Long lines scroll sideways by default; the header's toggle wraps them. */
.dsh-chat-code[data-wrap] .dsh-chat-code-pre { white-space: pre-wrap; overflow-wrap: anywhere; }
.dsh-chat-cite-link {
  color: var(--dsh-chat-accent-text); font-size: 11px; font-weight: 600;
  vertical-align: super; line-height: 0; padding: 0 2px; border-radius: 4px;
  text-decoration: none; white-space: nowrap;
  transition: background 150ms var(--dsh-chat-ease), color 150ms var(--dsh-chat-ease);
}
.dsh-chat-cite-link:hover { background: var(--dsh-chat-accent-soft); text-decoration: underline; }
/* What a citation points at, shown above (or below, near the top edge) the marker. */
.dsh-chat-cite-card {
  position: absolute; z-index: 60; width: 320px; max-width: calc(100% - 24px); box-sizing: border-box;
  display: flex; flex-direction: column; gap: 4px; padding: 10px 12px;
  border: 1px solid var(--dsh-chat-hairline); border-radius: 12px;
  background: var(--dsh-chat-panel); box-shadow: var(--dsh-chat-shadow);
  color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 400; line-height: 1.55;
  letter-spacing: 0; text-align: left; white-space: normal; overflow-wrap: anywhere;
  transform: translate(-50%, -100%); pointer-events: none;
}
.dsh-chat-cite-card[data-below] { transform: translate(-50%, 0); }
.dsh-chat-cite-card-title {
  display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
  font-size: 13px; font-weight: 600; line-height: 1.45;
}
.dsh-chat-cite-card-meta { color: var(--dsw-alias-label-secondary); }
.dsh-chat-cite-card-snippet {
  display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 3;
  color: var(--dsw-alias-label-secondary);
}

/* ---- markdown: lists, tasks, images, formulas, code colours ------------- */
.dsh-chat-md-li > .dsh-chat-md-list { margin: 4px 0 0; }
.dsh-chat-md-task {
  list-style: none; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; margin-left: -23px;
}
.dsh-chat-md-task > .dsh-chat-md-list { flex-basis: 100%; padding-left: 23px; }
.dsh-chat-md-checkbox {
  flex: none; position: relative; top: 2px; width: 14px; height: 14px; box-sizing: border-box;
  border: 1.5px solid var(--dsw-alias-label-tertiary); border-radius: 4px;
}
.dsh-chat-md-task[data-task="done"] .dsh-chat-md-checkbox {
  border-color: var(--dsh-chat-accent); background: var(--dsh-chat-accent);
}
.dsh-chat-md-task[data-task="done"] .dsh-chat-md-checkbox::after {
  content: ''; position: absolute; left: 3.5px; top: 0.5px; width: 3.5px; height: 7px;
  border: solid var(--dsh-chat-on-accent); border-width: 0 1.6px 1.6px 0; transform: rotate(45deg);
}
.dsh-chat-md-image {
  display: block; max-width: 100%; max-height: 420px; height: auto; margin: 10px 0;
  border: 1px solid var(--dsh-chat-hairline-soft); border-radius: var(--dsh-chat-radius-md);
}
.dsh-chat-md-image-fallback { color: var(--dsw-alias-label-secondary); font-size: 13px; }
.dsh-chat-md-math { white-space: nowrap; }
.dsh-chat-md-math-block { margin: 14px 0; padding: 2px 0; overflow-x: auto; overflow-y: hidden; }
.dsh-chat-md-math-block .katex-display { margin: 0; }
.dsh-chat-page {
  --dsh-chat-hl-keyword: #a626a4;
  --dsh-chat-hl-string: #2f8f3a;
  --dsh-chat-hl-number: #986801;
  --dsh-chat-hl-title: #2f5fd0;
  --dsh-chat-hl-comment: #8a8d94;
  --dsh-chat-hl-attr: #a86500;
  --dsh-chat-hl-meta: #6f7480;
}
body[data-ds-dark-theme] .dsh-chat-page {
  --dsh-chat-hl-keyword: #c678dd;
  --dsh-chat-hl-string: #98c379;
  --dsh-chat-hl-number: #d19a66;
  --dsh-chat-hl-title: #61afef;
  --dsh-chat-hl-comment: #8b909a;
  --dsh-chat-hl-attr: #e5c07b;
  --dsh-chat-hl-meta: #abb2bf;
}
.dsh-chat-code .hljs-comment, .dsh-chat-code .hljs-quote { color: var(--dsh-chat-hl-comment); font-style: italic; }
.dsh-chat-code .hljs-keyword, .dsh-chat-code .hljs-selector-tag, .dsh-chat-code .hljs-literal,
.dsh-chat-code .hljs-doctag, .dsh-chat-code .hljs-operator { color: var(--dsh-chat-hl-keyword); }
.dsh-chat-code .hljs-string, .dsh-chat-code .hljs-regexp, .dsh-chat-code .hljs-addition,
.dsh-chat-code .hljs-meta .hljs-string { color: var(--dsh-chat-hl-string); }
.dsh-chat-code .hljs-number, .dsh-chat-code .hljs-symbol, .dsh-chat-code .hljs-bullet,
.dsh-chat-code .hljs-link { color: var(--dsh-chat-hl-number); }
.dsh-chat-code .hljs-title, .dsh-chat-code .hljs-section, .dsh-chat-code .hljs-name { color: var(--dsh-chat-hl-title); }
.dsh-chat-code .hljs-attr, .dsh-chat-code .hljs-attribute, .dsh-chat-code .hljs-variable,
.dsh-chat-code .hljs-template-variable, .dsh-chat-code .hljs-params, .dsh-chat-code .hljs-property { color: var(--dsh-chat-hl-attr); }
.dsh-chat-code .hljs-type, .dsh-chat-code .hljs-built_in, .dsh-chat-code .hljs-class .hljs-title { color: var(--dsh-chat-hl-number); }
.dsh-chat-code .hljs-meta, .dsh-chat-code .hljs-deletion, .dsh-chat-code .hljs-subst { color: var(--dsh-chat-hl-meta); }
.dsh-chat-code .hljs-emphasis { font-style: italic; }
.dsh-chat-code .hljs-strong { font-weight: 600; }

/* ---- back to the latest reply ------------------------------------------ */
.dsh-chat-jump {
  position: absolute; left: 50%; bottom: 14px; z-index: 9;
  display: inline-grid; place-items: center; width: 34px; height: 34px; padding: 0;
  border: 1px solid var(--dsh-chat-hairline); border-radius: 50%;
  background: var(--dsh-chat-panel); color: var(--dsw-alias-label-secondary);
  box-shadow: var(--dsh-chat-shadow-soft); cursor: pointer;
  animation: dsh-chat-jump-in 180ms var(--dsh-chat-ease-out) both;
  transition: color 160ms var(--dsh-chat-ease), border-color 160ms var(--dsh-chat-ease),
    background 160ms var(--dsh-chat-ease);
}
.dsh-chat-jump:hover {
  color: var(--dsh-chat-accent-text); border-color: var(--dsh-chat-accent-line); background: var(--dsh-chat-surface);
}
.dsh-chat-jump:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 2px; }
@keyframes dsh-chat-jump-in {
  from { opacity: 0; transform: translate(-50%, 6px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}

/* ---- rich replies (OpenUI) --------------------------------------------- */
.dsh-chat-rich { margin: 2px 0 6px; max-width: 100%; min-width: 0; }
.dsh-chat-rich-canvas { min-width: 0; }
.dsh-chat-diagram { margin: 6px 0 4px; max-width: 100%; min-width: 0; }
.dsh-chat-diagram-scroll { max-width: 100%; overflow-x: auto; }
.dsh-chat-diagram-svg {
  display: block; width: 100%; height: auto; max-width: 100%; margin-inline: auto;
}
.dsh-chat-diagram-caption {
  margin-top: 6px; font-size: 12px; line-height: 1.45;
  color: var(--dsw-alias-label-secondary);
}
/*
 * The official overview-card style asks for width: 100% while adding its
 * padding and border outside that width. OpenUI's own app ships a global
 * border-box reset; this host injects only the component stylesheet, so each
 * card grows 22px wider than its grid track and overlaps the next one.
 */
.dsh-chat-rich .openui-overview-card { box-sizing: border-box; }
/*
 * Radix keeps a closing accordion panel mounted until its exit animation ends,
 * and the library's slideUp animation ends without the panel being unmounted
 * here — after the animation the panel has no height again, so the section the
 * reader just folded springs back open. Closing is therefore instant: the panel
 * is hidden (and unwrapped from the animation, which lets Radix unmount it).
 */
.dsh-chat-rich .openui-accordion-content[data-state="closed"] {
  display: none !important;
  animation: none !important;
}
/* Prose the model kept outside its program: the opening line and the summary. */
.dsh-chat-rich-prose { min-width: 0; }
.dsh-chat-rich-prose-lead { margin-bottom: 8px; }
.dsh-chat-rich-prose-trail { margin-top: 10px; }
.dsh-chat-rich-fallback {
  display: flex; flex-direction: column; gap: 8px; padding: 12px 14px;
  border: 1px solid var(--dsh-chat-hairline); border-radius: 12px;
  background: var(--dsh-chat-surface);
}
.dsh-chat-rich-fallback-title { font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.dsh-chat-rich-fallback-hint { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-chat-rich-retry {
  align-self: flex-start; height: 26px; padding: 0 12px; border: 0; border-radius: 7px;
  background: var(--dsh-chat-action-bg); color: var(--dsh-chat-on-accent);
  font: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
  transition: filter 160ms var(--dsh-chat-ease), transform 160ms var(--dsh-chat-ease-out);
}
.dsh-chat-rich-retry:hover { filter: brightness(1.06); }
.dsh-chat-rich-retry:active { transform: scale(0.96); }
.dsh-chat-rich-retry:focus-visible { outline: 2px solid var(--dsh-chat-accent); outline-offset: 1px; }
.dsh-chat-rich-raw { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-chat-rich-raw summary { cursor: pointer; }
.dsh-chat-rich-raw pre {
  margin: 8px 0 0; padding: 10px; border-radius: 8px; max-height: 240px; overflow: auto;
  background: var(--dsh-chat-surface-strong); color: var(--dsw-alias-label-secondary);
  white-space: pre-wrap; word-break: break-word;
  font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 11.5px; line-height: 1.6;
}
/* Markdown links the library renders for [n](url) citations and inline links. */
.dsh-chat-rich .openui-markdown-renderer-link {
  color: var(--dsh-chat-accent-text);
  text-decoration: none;
  border-bottom: 1px solid transparent;
}
.dsh-chat-rich .openui-markdown-renderer-link:hover {
  border-bottom-color: currentColor;
}
/* Small text keeps AA contrast in the light theme, where the tertiary label
   alone is about 3.7:1 on white. Half a step towards the secondary label
   reads the same in both themes. */
.dsh-chat-history-group-label,
.dsh-chat-icon-btn,
.dsh-chat-disclosure,
.dsh-chat-input::placeholder,
.dsh-chat-chevron,
.dsh-chat-code-copy,
.dsh-chat-code-wrap,
.dsh-chat-chip-remove {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 45%, var(--dsw-alias-label-secondary));
}

/* ---- crash fallback ---------------------------------------------------- */
.dsh-chat-crash {
  display: flex; flex-direction: column; gap: 10px; padding: 24px;
  height: 100%; box-sizing: border-box; overflow: auto;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
}
.dsh-chat-crash-title { margin: 0; font-size: 15px; font-weight: 600; }
.dsh-chat-crash-text {
  margin: 0; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);
  font-size: 12px; line-height: 1.6; white-space: pre-wrap; word-break: break-word;
  color: var(--dsw-alias-state-error-primary);
}

/* ---- scrollbars -------------------------------------------------------- */
/* WebKit pseudo-elements only: setting the standard scrollbar-width /
   scrollbar-color properties on an element makes Chromium ignore these rules,
   so the two must not be mixed. The scroll areas reserve their width with
   scrollbar-gutter instead. */
.dsh-chat-history-groups { scrollbar-gutter: stable; }
.dsh-chat-scroll::-webkit-scrollbar,
.dsh-chat-history-groups::-webkit-scrollbar,
.dsh-chat-picker-menu::-webkit-scrollbar,
.dsh-chat-usage-pop::-webkit-scrollbar { width: 10px; height: 10px; }
.dsh-chat-scroll::-webkit-scrollbar-track,
.dsh-chat-history-groups::-webkit-scrollbar-track,
.dsh-chat-picker-menu::-webkit-scrollbar-track,
.dsh-chat-usage-pop::-webkit-scrollbar-track { background: transparent; }
.dsh-chat-scroll::-webkit-scrollbar-thumb,
.dsh-chat-history-groups::-webkit-scrollbar-thumb,
.dsh-chat-picker-menu::-webkit-scrollbar-thumb,
.dsh-chat-usage-pop::-webkit-scrollbar-thumb {
  border: 3px solid transparent; border-radius: 999px;
  background-color: transparent; background-clip: content-box;
}
.dsh-chat-scroll:hover::-webkit-scrollbar-thumb,
.dsh-chat-history-groups:hover::-webkit-scrollbar-thumb,
.dsh-chat-picker-menu::-webkit-scrollbar-thumb,
.dsh-chat-usage-pop::-webkit-scrollbar-thumb {
  background-color: color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent);
}
.dsh-chat-scroll::-webkit-scrollbar-thumb:hover,
.dsh-chat-history-groups::-webkit-scrollbar-thumb:hover,
.dsh-chat-picker-menu::-webkit-scrollbar-thumb:hover,
.dsh-chat-usage-pop::-webkit-scrollbar-thumb:hover {
  background-color: color-mix(in srgb, var(--dsw-alias-label-primary) 30%, transparent);
}

/* ---- responsive -------------------------------------------------------- */
/* The column's default width is resolved in JS from the measured page width
   (defaultSidebarWidth), which is also what the splitter announces; a stored
   width is drawn as stored. */
/* Measured against the page, not the window: the frame's own sidebars and the
   dragged column decide how much room Chat really has. */
@container chat (max-width: 900px) {
  .dsh-chat-main { --dsh-chat-gutter: 16px; --dsh-chat-rail-gutter: 24px; }
  .dsh-chat-scroll { padding-top: 22px; padding-bottom: 28px; gap: 24px; }
  .dsh-chat-composer { padding-top: 6px; padding-bottom: 12px; }
}
@container chat (max-width: 720px) {
  .dsh-chat-msg-user .dsh-chat-msg-main { max-width: 88%; }
  .dsh-chat-head { padding: 0 14px; }
  .dsh-chat-picker-trigger { max-width: 46%; }
  .dsh-chat-empty-title { font-size: 25px; line-height: 32px; }
  .dsh-chat-sources-toggle { flex-wrap: wrap; row-gap: 2px; }
  .dsh-chat-sources-meta { margin-left: 0; width: 100%; text-align: left; }
}
/* The preview line goes when the column itself is narrow. */
@container history (max-width: 236px) {
  .dsh-chat-history-sub { display: none; }
}
/* ---- high contrast ----------------------------------------------------- */
/* Forced colours drop box-shadows and rewrite backgrounds. What is drawn with a
   pseudo-element background would vanish and a gradient fill would fight the
   system ink, so those keep their own colours, and the marks that carry
   meaning are redrawn in system colours. */
@media (forced-colors: active) {
  .dsh-chat-mode[data-active]::after,
  .dsh-chat-resizer:hover::after, .dsh-chat-resizer[data-dragging]::after, .dsh-chat-resizer:focus-visible::after,
  .dsh-chat-history-item::before,
  .dsh-chat-turn::before,
  .dsh-chat-typing::before,
  .dsh-chat-search-dot,
  .dsh-chat-msg:focus-visible::before,
  .dsh-chat-md-task[data-task="done"] .dsh-chat-md-checkbox::after {
    forced-color-adjust: none; background: CanvasText;
  }
  .dsh-chat-turn[data-active]::before, .dsh-chat-turn[data-preview]::before,
  .dsh-chat-turn:focus-visible::before { forced-color-adjust: none; background: Highlight; }
  .dsh-chat-send, .dsh-chat-editor-save, .dsh-chat-leaked-retry, .dsh-chat-rich-retry,
  .dsh-chat-history-item[data-active], .dsh-chat-bubble, .dsh-chat-avatar,
  .dsh-chat-source-item[data-cited] .dsh-chat-source-index, .dsh-chat-brand-mode {
    forced-color-adjust: none;
  }
  .dsh-chat-send, .dsh-chat-editor-save, .dsh-chat-leaked-retry, .dsh-chat-rich-retry { border: 1px solid ButtonText; }
  .dsh-chat-history-item[data-active] { outline: 1px solid Highlight; }
  .dsh-chat-composer-card:focus-within { outline: 2px solid Highlight; outline-offset: 1px; }
  .dsh-chat-composer-card { border: 1px solid CanvasText; }
}
@media (prefers-contrast: more) {
  .dsh-chat-page {
    --dsh-chat-hairline: color-mix(in srgb, var(--dsw-alias-label-primary) 28%, transparent);
    --dsh-chat-hairline-soft: color-mix(in srgb, var(--dsw-alias-label-primary) 20%, transparent);
  }
  .dsh-chat-mode, .dsh-chat-history-group-label, .dsh-chat-icon-btn, .dsh-chat-disclosure,
  .dsh-chat-input::placeholder, .dsh-chat-chevron, .dsh-chat-code-copy, .dsh-chat-code-wrap,
  .dsh-chat-chip-remove, .dsh-chat-chip-size, .dsh-chat-history-sub, .dsh-chat-source-meta,
  .dsh-chat-source-snippet, .dsh-chat-usage-key, .dsh-chat-model-note, .dsh-chat-draft-tokens {
    color: var(--dsw-alias-label-primary);
  }
}

/* ---- print ------------------------------------------------------------- */
@media print {
  .dsh-chat-history, .dsh-chat-resizer, .dsh-chat-composer, .dsh-chat-turns, .dsh-chat-jump,
  .dsh-chat-head-tools, .dsh-chat-head-leading, .dsh-chat-msg-actions, .dsh-chat-sr-only {
    display: none !important;
  }
  .dsh-chat-page, .dsh-chat-body, .dsh-chat-main, .dsh-chat-conversation, .dsh-chat-scroll {
    display: block; height: auto; min-height: 0; max-width: none; overflow: visible;
  }
  .dsh-chat-page { container-type: normal; background: #fff; color: #000; }
  .dsh-chat-main { background: none; }
  .dsh-chat-scroll { padding: 0; }
  .dsh-chat-msg, .dsh-chat-reasoning-body, .dsh-chat-code, .dsh-chat-sources, .dsh-chat-md-tablewrap {
    break-inside: avoid;
  }
  .dsh-chat-bubble, .dsh-chat-code, .dsh-chat-reasoning-body, .dsh-chat-sources, .dsh-chat-avatar {
    box-shadow: none; background: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dsh-chat-page, .dsh-chat-page *, .dsh-chat-page *::before, .dsh-chat-page *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
    scroll-behavior: auto !important;
  }
}
`

    // One string for the lifetime of the plugin: concatenating the two large
    // stylesheets on every ChatPage render was pure work for an unchanged value,
    // and the panel renders often while a reply streams.
    const CHAT_PAGE_CSS = CSS + MODE_CSS

    return {
      // A Remote namespace is its own dependency: without `remote.session` the
      // `ctx.remote.session` accessor does not exist (this is how the Agent's own
      // model selector declares it). `layout` supplies the sidebar transition.
      inject: ['slots', 'locale', 'remote', 'remote.models', 'remote.session', 'layout'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-chat: dictionaries')

        // Whatever is waiting to be written goes out when the page is hidden
        // or closed, instead of being lost with the debounce timer.
        ctx.effect(() => {
          if (typeof window === 'undefined' || typeof document === 'undefined') return undefined
          const flush = () => {
            store.flush()
            flushDrafts()
          }
          const onVisibility = () => {
            if (document.visibilityState === 'hidden') flush()
          }
          window.addEventListener('pagehide', flush)
          document.addEventListener('visibilitychange', onVisibility)
          return () => {
            window.removeEventListener('pagehide', flush)
            document.removeEventListener('visibilitychange', onVisibility)
          }
        }, 'dsh-chat: flush on hide')

        // ---- sequential Agent <-> Chat hand-off ----------------------------
        // The curtain stylesheet is injected for the plugin's lifetime: the
        // curtain must exist before the Chat panel (and its own <style>) mounts.
        ctx.effect(() => {
          if (typeof document === 'undefined' || document.head === null) return undefined
          const style = document.createElement('style')
          style.setAttribute('data-dsh-chat-stage', '')
          style.textContent = STAGE_CSS
          document.head.appendChild(style)
          return () => style.remove()
        }, 'dsh-chat: stage styles')

        const curtain = { element: null }
        const stage = { busy: false, disposed: false }

        /**
         * Publish a hand-off in flight on the document root. The frame's
         * New Session button and caption menus key off it (see STAGE_CSS): the
         * button stays hidden for the whole switch instead of appearing while
         * the Agent column closes, and the menus do not jump right and back.
         */
        function setStageMarker(busy) {
          if (typeof document === 'undefined' || document.documentElement === undefined) return
          if (busy) document.documentElement.setAttribute('data-dsh-chat-stage', 'busy')
          else document.documentElement.removeAttribute('data-dsh-chat-stage')
        }

        const resolveLayout = () => {
          try {
            return (typeof ctx.get === 'function' ? ctx.get('layout') : undefined) ?? ctx.layout ?? null
          } catch {
            return null
          }
        }

        // One sidebar button for both modes. The frame's button calls
        // `layout.toggleSidebar()`; while Chat is on screen (its panel is
        // mounted, so `toggle` is installed) that call drives Chat's column
        // and the Agent column stays as the hand-off left it. Every other
        // caller — including this plugin's own hand-off, via the saved
        // original — still reaches the Agent column.
        ctx.effect(() => {
          const layout = resolveLayout()
          if (layout === null || typeof layout.toggleSidebar !== 'function') return undefined
          const original = layout.toggleSidebar
          if (hostToggleSidebar.has(layout)) return undefined
          const routed = function (...args) {
            // Mid hand-off, neither column should move under the choreography.
            if (stage.busy) return undefined
            if (chatColumnStage.toggle !== null) {
              chatColumnStage.toggle()
              return undefined
            }
            return original.apply(this, args)
          }
          try {
            layout.toggleSidebar = routed
          } catch {
            return undefined
          }
          // A service proxy may hand out bound copies or refuse the write;
          // only share the button when a fresh lookup sees the routed method.
          const check = resolveLayout()
          if (check === null || check.toggleSidebar === original) {
            try { if (layout.toggleSidebar === routed) layout.toggleSidebar = original } catch {}
            return undefined
          }
          hostToggleSidebar.set(layout, original)
          sharedControls.enabled = true
          return () => {
            sharedControls.enabled = false
            hostToggleSidebar.delete(layout)
            try { if (layout.toggleSidebar === routed) layout.toggleSidebar = original } catch {}
          }
        }, 'dsh-chat: shared sidebar button')

        const delay = ms => new Promise(resolve => {
          if (!(ms > 0)) resolve()
          else setTimeout(resolve, ms)
        })

        /** One animation frame, bounded so a hidden window cannot stall the stage. */
        const frameTick = () => new Promise(resolve => {
          if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
            setTimeout(resolve, 16)
            return
          }
          let done = false
          let timer = null
          const finish = () => {
            if (done) return
            done = true
            if (timer !== null) clearTimeout(timer)
            try { window.cancelAnimationFrame?.(handle) } catch {}
            resolve()
          }
          const handle = window.requestAnimationFrame(finish)
          timer = setTimeout(finish, 80)
        })

        /** Two frames: the second one starts after the first has painted. */
        const nextPaint = () => frameTick().then(() => frameTick())

        /**
         * Wait for an element to appear or to go away. A MutationObserver
         * watches for the change itself, so the wait costs nothing while it
         * runs; the interval is only a safety net for a change that lands
         * between the first check and the subscription.
         * @param selector - CSS selector to watch.
         * @param present - whether the element should exist.
         * @param timeout - how long to wait, in ms.
         * @returns whether the wanted state was reached.
         */
        function waitForDom(selector, present, timeout = STAGE_MOUNT_TIMEOUT_MS) {
          return new Promise(resolve => {
            const started = Date.now()
            let observer = null
            let timer = null
            const test = () => {
              try { return document.querySelector(selector) !== null } catch { return false }
            }
            const finish = value => {
              if (observer !== null) { try { observer.disconnect() } catch {} observer = null }
              if (timer !== null) { clearInterval(timer); timer = null }
              resolve(value)
            }
            const check = () => {
              if (test() === present) { finish(true); return }
              if (Date.now() - started >= timeout) { finish(false); return }
            }
            if (typeof MutationObserver !== 'undefined' && document.body !== null) {
              observer = new MutationObserver(check)
              try {
                observer.observe(document.body, { childList: true, subtree: true })
              } catch { observer = null }
            }
            timer = setInterval(check, 120)
            check()
          })
        }

        /** Wait for the panel root to appear. */
        const waitForMount = (selector, timeout) => waitForDom(selector, true, timeout)

        /**
         * Wait for the panel to be swapped: the outgoing root gone AND the
         * incoming one present.
         *
         * These are not the same instant in a real host. The outgoing panel
         * unmounts first and the incoming one arrives a frame or two later,
         * and in between the main panel is empty. Revealing over that gap is
         * what made the exit flash: the wash lifted while the panel underneath
         * still showed the outgoing surface. Waiting for the outgoing root
         * alone is not enough, so this waits for both.
         *
         * @param outgoing - CSS selector of the panel that is leaving.
         * @param incoming - CSS selector of the panel that is arriving.
         * @param timeout - how long to wait, in ms.
         * @returns whether the swap completed.
         */
        function waitForSwap(outgoing, incoming, timeout = STAGE_MOUNT_TIMEOUT_MS) {
          return new Promise(resolve => {
            const started = Date.now()
            let observer = null
            let timer = null
            const swapped = () => {
              try {
                return document.querySelector(outgoing) === null
                  && document.querySelector(incoming) !== null
              } catch { return false }
            }
            const finish = value => {
              if (observer !== null) { try { observer.disconnect() } catch {} observer = null }
              if (timer !== null) { clearInterval(timer); timer = null }
              resolve(value)
            }
            const check = () => {
              if (swapped()) { finish(true); return }
              if (Date.now() - started >= timeout) { finish(false); return }
            }
            if (typeof MutationObserver !== 'undefined' && document.body !== null) {
              observer = new MutationObserver(check)
              try {
                observer.observe(document.body, { childList: true, subtree: true })
              } catch { observer = null }
            }
            timer = setInterval(check, 120)
            check()
          })
        }

        /**
         * Wait until the incoming surface has stopped settling.
         *
         * The host publishes its own readiness: the conversation panel marks
         * itself `data-phase="settling"` while the session it shows is still
         * opening, and only then moves to the settled phase. A wash that
         * lifts over a surface which is still arriving shows its content
         * popping in afterwards — the flicker this wait exists to prevent.
         *
         * The wait is bounded: a session that takes its time must not hold
         * the hand-off, and the host's own panel switch does not wait either.
         *
         * @param timeout - how long to wait at most, in ms.
         * @returns a promise that ends when the surface has settled.
         */
        function waitForSurfaceSettled(timeout = 200) {
          return new Promise(resolve => {
            const started = Date.now()
            const check = () => {
              let settling = false
              try { settling = document.querySelector('[data-phase="settling"]') !== null } catch { settling = false }
              if (!settling || Date.now() - started >= timeout) { resolve(); return }
              setTimeout(check, 30)
            }
            check()
          })
        }

        function reducedMotionNow() {
          try { return prefersReducedMotion() } catch { return false }
        }

        /** The host track transition duration, read from its public token. */
        function hostMotionMs() {
          return hostTrackMotionMs()
        }

        function hideVeilInstant() {
          const el = curtain.element
          if (el === null) return
          el.style.transition = 'none'
          el.style.opacity = '0'
          el.style.visibility = 'hidden'
          el.style.pointerEvents = 'none'
          el.removeAttribute('data-phase')
        }

        /**
         * Wash the curtain in over the outgoing surface.
         * @param duration - the wash's length, in ms.
         * @returns a promise that ends when the curtain is opaque. The
         * transition itself ends it, so the next phase starts on the frame
         * the wash ends instead of on a timer that drifts from it.
         *
         * The wash never restarts over one that is already up. Restarting it
         * would reset the opacity to zero and drop the cover for a frame,
         * which shows the outgoing surface again — a flash in the middle of
         * the hand-off.
         */
        async function showVeil(duration) {
          let el = curtain.element
          if (el === null) { await frameTick(); el = curtain.element }
          if (el === null) return
          // A wash is already under way: let that one finish rather than
          // starting another over it. The caller still needs the curtain to be
          // opaque, so the wait is on the opacity, not on the start.
          if (el.getAttribute('data-phase') === 'cover') {
            await waitForOpacity(el, 1, duration + 400)
            return
          }
          el.style.transition = 'none'
          el.style.visibility = 'visible'
          el.style.opacity = '0'
          el.style.pointerEvents = 'auto'
          el.setAttribute('data-phase', 'cover')
          // Flush the starting opacity so the transition runs from 0 to 1.
          void el.offsetWidth
          el.style.transition = `opacity ${duration}ms ${STAGE_EASE_TRACK}`
          el.style.opacity = '1'
          await waitForTransition(el, 'opacity', duration + 200)
        }

        /**
         * Wait until the curtain's opacity reaches a value.
         * @param el - the curtain element.
         * @param target - the opacity to wait for.
         * @param timeout - how long to wait at most, in ms.
         * @returns a promise that ends when the opacity has been reached.
         */
        function waitForOpacity(el, target, timeout) {
          return new Promise(resolve => {
            const started = Date.now()
            const check = () => {
              const current = Number(el.style.opacity || 0)
              if (current >= target || Date.now() - started >= timeout) { resolve(); return }
              requestAnimationFrame(check)
            }
            check()
          })
        }

        /**
         * Dissolve the curtain back out over the surface that is already
         * painted underneath it. The incoming surface keeps its own opacity:
         * the wash is the only thing that changes, so the hand-off is one
         * alpha blend rather than a fade of the whole page.
         * @param duration - the dissolve's length, in ms.
         * @returns a promise that ends when the curtain is gone.
         */
        async function fadeVeilOut(duration) {
          const el = curtain.element
          if (el === null) return
          el.setAttribute('data-phase', 'reveal')
          el.style.transition = `opacity ${duration}ms ${STAGE_EASE_SETTLE}`
          el.style.opacity = '0'
          await waitForTransition(el, 'opacity', duration + 200)
          hideVeilInstant()
        }

        /**
         * Time a wash so that it ends with a column slide: it begins a moment
         * before the slide does and finishes with it, so the two read as one
         * move instead of a slide that stops and a wash that starts.
         * @param duration - the length of the column slide, in ms.
         * @returns a promise that ends when the curtain is opaque.
         */
        function washOverTail(duration) {
          const lead = Math.min(STAGE_WASH_LEAD_MS, Math.max(0, duration - 60))
          return delay(duration - lead).then(() => showVeil(lead))
        }

        /**
         * Slide the incoming surface's own furniture into place: the
         * conversation column and the two bars around the transcript. Only
         * these small elements move — the transcript itself never animates,
         * because in a long conversation it is a large tree and animating it
         * as a whole would ask the browser to keep the entire page as one
         * composited texture. The move starts under the opaque wash, so what
         * the reader sees is the column and the bars arriving while the wash
         * thins over them.
         * @param root - the incoming surface's root element.
         * @returns a promise that ends when the settle is done.
         */
        function settleSurface(root) {
          if (root === null) return Promise.resolve()
          const items = [
            { selector: '.dsh-chat-history', x: -STAGE_SETTLE_COLUMN_PX, y: 0 },
            { selector: '.dsh-chat-head', x: 0, y: -STAGE_SETTLE_SHIFT_PX },
            { selector: '.dsh-chat-composer', x: 0, y: STAGE_SETTLE_SHIFT_PX },
          ]
          const animations = []
          try {
            for (const item of items) {
              const element = root.querySelector(item.selector)
              if (element === null || typeof element.animate !== 'function') continue
              animations.push(element.animate([
                { transform: `translate(${item.x}px, ${item.y}px)` },
                { transform: 'translate(0px, 0px)' },
              ], { duration: STAGE_SETTLE_MS, easing: STAGE_EASE_SETTLE, fill: 'both' }))
            }
          } catch {
            for (const animation of animations) { try { animation.cancel() } catch {} }
            return Promise.resolve()
          }
          if (animations.length === 0) return Promise.resolve()
          return new Promise(resolve => {
            let done = false
            let timer = null
            const finish = () => {
              if (done) return
              done = true
              if (timer !== null) clearTimeout(timer)
              // Cancelling drops the fill, so the elements go back to their
              // own styles: no transform is left behind on the surface.
              for (const animation of animations) { try { animation.cancel() } catch {} }
              resolve()
            }
            timer = setTimeout(finish, STAGE_SETTLE_MS + 160)
            Promise.all(animations.map(animation => animation.finished.catch(() => {}))).then(finish)
          })
        }

        /**
         * Wait until the host's own grid transition has settled. AppFrame marks
         * its frame with data-animating for the duration; the timer fallback
         * covers hosts that never ran a track transition.
         */
        function waitTrackSettled(duration) {
          if (!(duration > 0)) return Promise.resolve()
          return new Promise(resolve => {
            frameTick().then(() => {
              let frame = null
              try { frame = document.querySelector('[data-animating]') } catch {}
              if (frame === null) {
                setTimeout(resolve, duration + 40)
                return
              }
              let done = false
              let observer = null
              let timer = null
              const finish = () => {
                if (done) return
                done = true
                if (timer !== null) clearTimeout(timer)
                try { observer?.disconnect() } catch {}
                resolve()
              }
              if (typeof MutationObserver !== 'undefined') {
                observer = new MutationObserver(() => {
                  if (!frame.hasAttribute('data-animating')) finish()
                })
                try {
                  observer.observe(frame, { attributes: true, attributeFilter: ['data-animating'] })
                } catch { observer = null }
              }
              timer = setTimeout(finish, duration + 140)
              if (!frame.hasAttribute('data-animating')) finish()
            })
          })
        }

        /**
         * Wait until an element has stopped resizing.
         *
         * This is what the hand-off actually needs: the host opens its
         * sidebar by animating the frame's grid columns, and the panel in the
         * centre column re-lays-out on every frame of that move. Watching
         * the panel's own box tells the hand-off directly that the surface
         * has come to rest, without depending on how the host marks its own
         * transition.
         *
         * @param element - the element to watch.
         * @param quietFrames - how many unchanged frames end the wait.
         * @param minFrames - how many frames to look at before accepting a
         * quiet period, so a move that has not committed yet is not read as
         * a finished one.
         * @param timeout - how long to wait at most, in ms.
         * @returns a promise that ends when the element is at rest.
         */
        function waitForRest(element, quietFrames = 2, minFrames = 4, timeout = 600) {
          if (element === null || typeof ResizeObserver === 'undefined') return Promise.resolve()
          return new Promise(resolve => {
            const started = Date.now()
            let observer = null
            let timer = null
            let frame = null
            let quiet = 0
            let frames = 0
            let done = false
            const finish = () => {
              if (done) return
              done = true
              if (observer !== null) { try { observer.disconnect() } catch {} observer = null }
              if (timer !== null) { clearTimeout(timer); timer = null }
              if (frame !== null) { try { cancelFrame(frame) } catch {} frame = null }
              resolve()
            }
            observer = new ResizeObserver(() => { quiet = 0 })
            try { observer.observe(element) } catch { observer = null; finish(); return }
            timer = setTimeout(finish, timeout)
            const tick = () => {
              if (done) return
              frames += 1
              quiet += 1
              const settled = quiet >= quietFrames && frames >= minFrames
              if (settled || Date.now() - started >= timeout) { finish(); return }
              frame = requestFrame(tick)
            }
            frame = requestFrame(tick)
          })
        }

        function ChatCurtainView() {
          const ref = useRef(null)
          useLayoutEffect(() => {
            curtain.element = ref.current
            return () => {
              if (curtain.element === ref.current) curtain.element = null
            }
          }, [])
          return h('div', {
            ref,
            className: 'dsh-chat-curtain',
            'data-dsh-chat-curtain': '',
            'aria-hidden': 'true',
          })
        }

        /**
         * Agent -> Chat, one continuous move:
         *   1. the Agent column closes, and the wash runs over the tail of that
         *      slide, so the two read as one move instead of two
         *   2. under the opaque wash the panel is swapped and Chat mounts at
         *      its final width
         *   3. the wash dissolves back over the painted Chat surface while the
         *      column and the bars around the transcript slide into place
         */
        /**
         * A hand-off hides or unmounts the control the reader activated, which
         * drops keyboard focus onto the body. If the switch was started from
         * the mode switch, focus is handed to the counterpart on the surface
         * that arrives — and only if nothing else has taken it meanwhile.
         */
        function rememberModeFocus() {
          const active = typeof document === 'undefined' ? null : document.activeElement
          return active instanceof Element && active.closest('.dsh-chat-mode') !== null
        }

        function handOffFocus(toChat, wanted) {
          if (!wanted || typeof document === 'undefined') return
          const active = document.activeElement
          if (active !== null && active !== document.body && active.isConnected) return
          const target = toChat
            ? document.querySelector('.dsh-chat-page .dsh-chat-mode') ?? document.querySelector('.dsh-chat-page .dsh-chat-input')
            : document.querySelector('.dsh-chat-mode[data-active]')
          if (target !== null && typeof target.focus === 'function') target.focus({ preventScroll: true })
        }

        async function enterChatStage() {
          const layout = resolveLayout()
          if (layout === null || stage.busy || stage.disposed) return
          if (typeof layout.selectPanel !== 'function') return
          let active = null
          try { active = layout.panelInfo?.getSnapshot?.()?.activePanelId ?? null } catch {}
          if (active === PANEL_KEY) return
          stage.busy = true
          setStageMarker(true)
          try {
            const wanted = rememberModeFocus()
            const reduced = reducedMotionNow()
            const motion = hostMotionMs()
            const collapsed = collapseAgentSidebar(layout)
            if (collapsed) sidebarHandoff.collapsedByChat = true
            if (reduced) {
              // With reduced motion there is nothing to wait for: the host's
              // own slide is off as well, so the switch is direct.
            } else if (collapsed) {
              // The wash ends with the host's column slide.
              await Promise.all([washOverTail(motion), waitTrackSettled(motion)])
            } else if (motion > 0 && document.querySelector('[data-animating]') !== null) {
              // A sidebar animation the user started may still be running even
              // though the column already reports itself collapsed; let it settle
              // before the wash starts.
              await waitTrackSettled(motion)
            }
            if (stage.disposed) return
            if (!reduced && !collapsed) await showVeil(STAGE_WASH_MS)
            if (stage.disposed) return
            layout.selectPanel(PANEL_KEY)
            const mounted = await waitForMount('[data-dsh-chat-page]', STAGE_MOUNT_TIMEOUT_MS)
            if (mounted) {
              // Let the mounted panel paint under the opaque wash first.
              await nextPaint()
            }
            if (stage.disposed) return
            const root = mounted ? document.querySelector('[data-dsh-chat-page]') : null
            if (root === null) {
              if (!reduced) await fadeVeilOut(STAGE_WASH_OUT_MS)
              else hideVeilInstant()
              return
            }
            if (reduced) {
              hideVeilInstant()
              handOffFocus(true, wanted)
              return
            }
            // The dissolve and the settle run together: the wash thins over
            // the painted surface while the column and the bars move into
            // place. Nothing the size of the transcript is animated.
            await Promise.all([fadeVeilOut(STAGE_WASH_OUT_MS), settleSurface(root)])
            handOffFocus(true, wanted)
          } catch {
            hideVeilInstant()
          } finally {
            stage.busy = false
            setStageMarker(false)
          }
        }

        /**
         * Chat -> Agent, the mirror of the entry. Entry opens with a column
         * closing, so exit opens the same way:
         *   1. Chat's own left column closes, and the wash runs over the tail
         *      of that slide; skipped when the column is already hidden
         *   2. under the opaque wash the panel is swapped
         *   3. still under the opaque wash, the Agent column opens again and
         *      is waited out
         *   4. only then does the wash dissolve, over an Agent view that is
         *      already at its final width and no longer reflowing
         *
         * Step 3 is what keeps the two directions feeling alike. The host
         * opens the column by animating the frame's grid columns, which
         * re-lays-out the Agent view on every frame of the move; running that
         * move under a thinning wash shows a half-transparent page whose text
         * re-wraps frame by frame, and that reads as a flicker. Entry has no
         * column moving while its wash thins, which is why it never did.
         */
        async function leaveChatStage() {
          const layout = resolveLayout()
          if (layout === null || stage.busy || stage.disposed) return
          if (typeof layout.selectPanel !== 'function') return
          let active = null
          try { active = layout.panelInfo?.getSnapshot?.()?.activePanelId ?? null } catch {}
          if (active !== PANEL_KEY) {
            // Coming from another host panel (Plugins, Schedules, ...) there is
            // no Chat surface to veil; selecting Agent is just the old direct
            // panel switch.
            try { layout.selectPanel(null) } catch { /* the registry may be mid-teardown */ }
            return
          }
          stage.busy = true
          setStageMarker(true)
          try {
            const wanted = rememberModeFocus()
            const reduced = reducedMotionNow()
            // Mirror of entry's first step: the column the reader can see
            // closes first. This slide is transient — the stored layout is
            // untouched, so reopening Chat finds the column as it was left.
            // The wash is timed to end with that slide, so the two read as one
            // move; the hook reports the slide's length once it is under way.
            let announceWash = null
            let slideStarted = false
            const washGate = new Promise(resolve => { announceWash = resolve })
            const collapsing = chatColumnStage.collapse?.(duration => {
              if (reduced) return
              slideStarted = true
              announceWash(washOverTail(duration))
            }) ?? Promise.resolve(false)
            await collapsing
            if (!reduced) {
              // The slide and the wash that covers its tail are one move, so
              // the wash is waited for here rather than raced against the
              // slide. Racing them was wrong: the slide settling and the
              // slide never happening are different events, and the race
              // treated the first as the second. That started a second wash
              // over a curtain that was already up, which dropped the cover
              // for a frame and showed the outgoing page again — the flash.
              if (slideStarted) await washGate
              else await showVeil(STAGE_WASH_MS)
            }
            if (stage.disposed) return
            let switched = false
            // The frame's main panel: the element the Agent view is laid out
            // in, and the one whose box tells the hand-off that the column
            // move has come to rest. It is captured before the swap, because
            // the host drops the panel marker along with the panel.
            const centre = document.querySelector('[data-global-panel]')
            try {
              layout.selectPanel(null)
              // Wait for the swap itself, not just for the outgoing panel to
              // go: in a real host the incoming panel arrives a frame or two
              // later, and revealing over that gap showed the outgoing
              // surface for an instant — the flash. The entry waits for its
              // panel to *appear*; the exit now waits for the same thing.
              switched = await waitForSwap('[data-dsh-chat-page]', AGENT_PANEL_SELECTOR, STAGE_SWAP_TIMEOUT_MS)
            } finally {
              // The switch did not take: give the reader their column back.
              if (!switched) chatColumnStage.restore?.()
            }
            // The column move is waited out before anything is revealed: the
            // wash is the only thing that changes while the reader can see
            // through it. The wait watches the panel's own box, so it ends
            // when the surface has actually come to rest.
            if (!reduced && switched) {
              await waitForRest(centre)
            }
            // The Agent panel replays its session after the swap, so it can
            // still be arriving when the column has settled. Wait for that
            // too, then paint once, all under the opaque wash.
            if (!reduced) await waitForSurfaceSettled()
            await nextPaint()
            if (stage.disposed) return
            // The column opening and the dissolve run together, the way the
            // entry runs its wash and its settle together: one motion, not
            // two with a gap between them.
            //
            // Run in series the reader sees the Agent surface appear, then a
            // pause, and only then the column sliding out — the surface sits
            // still while the reader waits for the motion to start, which
            // reads as a hitch. The entry never does this, because its wash
            // and its settle overlap.
            //
            // The column used to open under the opaque wash with the host's
            // transition suppressed, so it appeared in a single step with no
            // visible motion at all. Opening it alongside the dissolve gives
            // the motion back and removes the gap.
            //
            // The marker puts that move on the shorter, decelerating curve the
            // Chat side's settle uses, so the two directions feel like the
            // same motion rather than merely the same shape.
            const expandMarker = typeof document !== 'undefined' ? document.documentElement : null
            const expanding = (async () => {
              // Only when the switch actually happened: otherwise the reader
              // is still looking at Chat, and opening the Agent column beside
              // it would show a column that has no business being there.
              if (!switched || !sidebarHandoff.collapsedByChat) return
              if (expandMarker !== null && !reduced) expandMarker.setAttribute('data-dsh-chat-expand', 'fast')
              try {
                restoreAgentSidebar(layout)
                if (!reduced) await waitForRest(centre)
              } finally {
                if (expandMarker !== null) expandMarker.removeAttribute('data-dsh-chat-expand')
              }
            })()
            if (reduced) {
              hideVeilInstant()
              await expanding
            } else {
              await Promise.all([fadeVeilOut(STAGE_WASH_OUT_MS), expanding])
            }
            handOffFocus(false, wanted)
          } catch {
            hideVeilInstant()
            chatColumnStage.restore?.()
          } finally {
            stage.busy = false
            setStageMarker(false)
          }
        }

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'dsh-chat-transition',
          order: 1000,
        }, ChatCurtainView))

        // Collapse the Agent navigation column on entering Chat. The layout
        // service is the frame's own contract; the effect is disposed with it.
        // The watcher is only a fallback for host-driven panel changes; the
        // staged switch above owns the normal Agent <-> Chat buttons.
        ctx.effect(() => watchChatPanel(resolveLayout(), () => stage.busy), 'dsh-chat: sidebar hand-off')

        // A dispose in the middle of a hand-off must never strand the curtain.
        ctx.effect(() => () => {
          stage.disposed = true
          stage.busy = false
          hideVeilInstant()
          setStageMarker(false)
        }, 'dsh-chat: stage cleanup')

        const translate = typeof ctx.locale.bind === 'function'
          ? ctx.locale.bind(NS)
          : key => fallbackTranslate(key)

        // Capture the plugin context so the panel never depends on slot props.
        loadModelCatalog = () => {
          // Current DSH exposes the shared catalog on `remote.models.catalog()`
          // (the `modelController` service's `models` namespace). Older builds
          // exposed it on `remote.session.modelCatalog()`; keep that as a fallback
          // so the panel still opens against an older Host.
          let models
          try {
            models = ctx.remote?.models ?? ctx.get('remote.models')
          } catch {
            models = undefined
          }
          if (models !== undefined && typeof models.catalog === 'function') {
            return models.catalog()
          }
          let session
          try {
            session = ctx.remote?.session ?? ctx.get('remote.session')
          } catch {
            session = undefined
          }
          if (session === undefined || typeof session.modelCatalog !== 'function') {
            throw new Error('The model catalog channel is unavailable in the client')
          }
          return session.modelCatalog()
        }

        function ChatPanel(props) {
          return h(ChatErrorBoundary, { title: translate('panel.title') },
            h(ChatPage, { ...props, onSelectAgent: () => { void leaveChatStage() } }))
        }

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_KEY,
          locale: NS,
        }, ChatPanel))

        // Chat is a peer mode of Agent, not a utility panel: the switch rides
        // the New-session row (above the host button, via the HOC's order) and
        // the same control sits at the top of Chat's own left column.
        ctx.slots.inject('sidebar.session.action', () => ctx.slots.register({
          name: 'sidebar.session.action',
          id: 'dsh-chat-mode',
          order: -1,
          locale: NS,
          inject: () => ({
            openChat: () => { void enterChatStage() },
            openAgent: () => { void leaveChatStage() },
          }),
        }, ChatModeLayer))
      },
    }
  },
})
