export function Bowl() {
  return (
    <svg viewBox="0 0 300 230" aria-hidden className="bowl">
      <ellipse
        cx="150"
        cy="202"
        rx="112"
        ry="12"
        fill="#082e27"
        opacity=".28"
      />
      <g stroke="#efa953" strokeWidth="7" strokeLinecap="round">
        <path d="M150 115L272 10M165 122L287 32" />
      </g>
      <ellipse cx="146" cy="122" rx="122" ry="57" fill="#fdf1cd" />
      <ellipse cx="146" cy="121" rx="115" ry="50" fill="#764127" />
      <g fill="#83bc58">
        {[0, 1, 2, 3, 4].map((i) => (
          <ellipse
            key={i}
            cx="199"
            cy="85"
            rx="21"
            ry="39"
            transform={"rotate(" + i * 24 + " 195 120)"}
            stroke="#346f45"
            strokeWidth="3"
          />
        ))}
      </g>
      <path
        d="M38 124Q23 90 61 88Q69 50 105 68Q119 39 155 64Q181 51 192 89Q231 107 196 142Z"
        fill="#fffdf2"
      />
      <g fill="#ff8053">
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            x={45 + i * 23}
            y={97 + i * 3}
            width="21"
            height="43"
            rx="7"
            transform="rotate(25 80 115)"
          />
        ))}
      </g>
      <path
        d="M114 121C93 98 123 73 145 82C173 58 204 98 190 125Q147 152 114 121"
        fill="#fff"
        stroke="#eddbac"
        strokeWidth="3"
      />
      <circle cx="152" cy="105" r="21" fill="#ffb230" />
      <path
        d="M141 101Q144 95 152 94"
        fill="none"
        stroke="#ffe289"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path d="M112 186H180V204H112Z" fill="#d39052" />
      <path
        d="M24 121Q146 158 268 121Q248 201 146 201Q45 201 24 121"
        fill="#ffcd83"
      />
      <path
        d="M30 136Q146 172 262 136M41 153Q146 186 251 153"
        stroke="#df6139"
        strokeWidth="6"
        fill="none"
      />
      <path
        d="M27 71v-24M15 59h24M210 28v-16M202 20h16"
        stroke="#ffd892"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
