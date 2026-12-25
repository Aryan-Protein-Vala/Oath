export function Brand() {
  return (
    <span className="brand">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path
          fill="#121214"
          stroke="#fff"
          strokeWidth="2"
          d="M4 42Q1 15 29 10Q52 11 52 43L42 58H10Z"
        />
        <path
          fill="#fff"
          d="M10 36C10 17 43 16 43 35Q43 42 37 44L36 50Q27 54 17 50L16 45Q10 43 10 36Z"
        />
        <g fill="#111">
          <circle cx="19" cy="35" r="5" />
          <circle cx="34" cy="35" r="5" />
          <path d="M24 43l3-5 3 5z" />
        </g>
        <path
          fill="#f32b24"
          d="M55 5l5 1-12 56-6-1 9-40Q41 8 16 7Q37-1 54 10Z"
        />
      </svg>
      <svg
        viewBox="0 0 145 40"
        className="lettering"
        fill="currentColor"
        aria-hidden="true"
      >
        <g transform="translate(7 1) skewX(-10)" fillRule="evenodd">
          <path d="M0 19Q0 0 19 0T38 19T19 38T0 19M12 19Q12 29 19 29T26 19T19 9T12 19" />
          <path d="M35 37L47 1H63L75 37H62L60 30H49L47 37ZM51 22H58L55 9Z" />
          <path d="M67 1H101V11H90V37H78V11H70ZM104 1H116V14H126V1H138V37H126V24H116V37H104Z" />
        </g>
      </svg>
      <span className="sr-only">OATH</span>
    </span>
  );
}

// One silhouette, with optional poster artwork around the full-size figure.
export function Reaper({ poster = false }: { poster?: boolean }) {
  return (
    <svg
      viewBox="0 0 540 510"
      aria-hidden="true"
      className={poster ? "clock-art" : "pal"}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {poster && (
        <g>
          <circle cx="266" cy="260" r="199" fill="#ed3029" />
          <path
            fill="#c21f20"
            d="M79 328Q250 382 462 225Q474 371 343 443Q165 508 79 328"
          />
          <g fill="currentColor">
            <path className="stardust" d="M65 98l6 24 23 7-23 6-6 24-6-24-24-6 24-7zM486 282l5 17 17 5-17 5-5 18-5-18-17-5 17-5zM132 405l5 17 16 5-16 5-5 16-5-16-16-5 16-5z" />
            <ellipse cx="276" cy="486" rx="105" ry="7" opacity=".13" />
          </g>
          <path
            d="M26 308l50-16m-35 40 27-9M451 396l18 15m-6-42 28 15"
            stroke="currentColor"
            strokeWidth="5"
          />
        </g>
      )}
      <g className="specter" stroke="#0d0d10" strokeWidth="7">
        <path
          fill="#ec2a22"
          d="M183 289Q108 288 53 356L89 352 72 381Q132 343 196 351Z"
        />
        <path
          fill="#17171c"
          d="M188 275Q174 375 104 395L151 397 122 420Q170 427 207 410Q229 461 270 447L256 427Q324 456 355 420L327 414Q376 404 381 367L351 377 321 282Z"
        />
        <path
          stroke="none"
          fill="#35343e"
          d="M202 318Q197 391 149 409Q182 409 208 396L232 426 224 380 238 393 233 336ZM280 357L305 413 320 401 340 398Q315 380 300 346Z"
        />
        <path
          fill="#111114"
          d="M195 302Q115 317 106 264L154 231 202 266M317 300L385 260 417 314Q390 364 317 351Z"
        />
        <g transform="rotate(-7 250 207)">
          <path
            fill="#111114"
            d="M119 227Q94 131 196 87Q246 57 323 94L364 84 348 108Q407 164 393 244Q388 310 262 313Q130 318 119 227Z"
          />
          <path
            stroke="none"
            fill="#33323c"
            d="M130 206Q110 128 209 90L188 112Q249 69 310 102Q197 87 130 206M315 113Q382 142 380 237L367 214 369 260Q352 144 315 113"
          />
          <path
            stroke="#514f5c"
            strokeWidth="4"
            d="M141 237Q129 187 180 153Q268 97 337 172Q380 223 342 273"
            fill="#070709"
          />
          <path
            fill="#fffaf1"
            d="M155 225Q152 161 242 148Q321 140 337 211Q346 253 309 263L306 280Q252 303 198 280L194 265Q155 264 155 225Z"
          />
          <path
            stroke="none"
            fill="#ddd7d2"
            d="M165 227Q179 266 214 251L211 271Q252 284 302 270L302 278Q257 295 202 277L197 261Q169 259 165 227"
          />
          <g fill="#101013" stroke="none">
            <path d="M183 215Q186 190 209 194L234 204Q239 243 205 242Q181 242 183 215ZM266 202L286 189Q308 183 311 208Q316 234 292 236Q265 236 266 202Z" />
            <path d="M243 250Q248 226 256 246L258 251 251 249 244 253Z" />
          </g>
          <g className="glint" fill="#ff3930" stroke="none">
            <path d="M210 203l3 10 10 3-10 3-3 10-3-10-10-3 10-3zM289 197l3 10 10 3-10 3-3 10-3-10-10-3 10-3Z" />
          </g>
          <path
            d="M222 269q28 8 60-5m-44 3 1 12m14-13 1 12m13-15 2 12"
            strokeWidth="4"
            fill="none"
          />
          <path
            stroke="#e82c27"
            strokeWidth="4"
            d="M177 244l6-5m4 10 5-5m121-11 6-6"
          />
        </g>
        <path
          fill="#e82b25"
          d="M187 298Q246 332 332 277L330 310Q280 351 204 327Z"
        />
        <path
          fill="none"
          stroke="#ff8781"
          strokeWidth="3"
          d="M226 319Q275 326 316 300"
        />
        <path
          fill="#fdf7ed"
          d="M114 274Q84 251 96 230L79 202Q74 190 87 187Q95 185 114 214L126 214 134 186Q142 171 151 183Q157 187 146 221Q169 238 144 262Z"
        />
        <path
          fill="none"
          strokeWidth="5"
          d="M98 229q15-10 30 2l-9 15m7-29q18 11 9 21"
        />
        <path fill="#34333d" d="M364 445L421 48 441 51 384 448Z" />
        <path fill="#d6d6db" d="M437 75Q343-30 143 64Q328 28 421 139Z" />
        <path
          fill="#fff"
          strokeWidth="3"
          d="M145 64Q341 3 422 116L421 139Q319 30 145 64"
        />
        <path fill="#e52b24" d="M410 80L453 90 444 127 403 118Z" />
        <path
          fill="#fffaf5"
          d="M378 279Q387 263 404 270L425 279Q436 286 427 297Q433 306 422 313Q420 327 402 323L381 316Q362 310 378 279Z"
        />
        <path d="M395 287l31 10m-35 4 30 11" strokeWidth="4" />
        <path d="M384 386l-5 42m49-368-2 11" stroke="#fafafa" strokeWidth="3" />
      </g>
    </svg>
  );
}
