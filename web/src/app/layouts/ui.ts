import { Component, Input } from '@angular/core';
import { Chronicle } from '../core/workspace';

const paths: Record<string, string> = {
  menu: 'M3 5h18M3 12h18M3 19h18',
  close: 'M5 5l14 14M5 19L19 5',
  home: 'M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z',
  flag: 'M5 22V3q4-2 8 0t7 0v11q-4 2-8 0t-7 0',
  sheet: 'M6 2h9l5 5v15H4V2h2M14 2v6h6M8 13h8M8 17h6',
  world: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  book: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  settings: 'M3 6h4m4 0h10M3 18h11m4 0h3M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  dice: 'M12 2 22 8v9l-10 5-10-5V8zM2 8l10 5 10-5M12 13v9M12 7v.1M7 14v.1M17 14v.1',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
  bell: 'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 21h4',
  plus: 'M4 12h16M12 4v16',
  star: 'm12 2 3 6.5 7 .9-5 5 .9 7-5.9-3.5-6 3.5 1-7-5-5 7-.9z',
  list: 'M4 5h.1M8 5h13M4 12h.1M8 12h13M4 19h.1M8 19h13',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  calendar: 'M3 5h18v16H3zM8 3v4m8-4v4M3 10h18',
  shield: 'M12 2 3 6q0 12 9 16 9-4 9-16z',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21q0-7 8-7t8 7',
  library: 'M4 4v16m4-16v16m4-16v16m3-16 5 16',
  pen: 'M3 21l1-5L17 3l4 4-13 13zM14 6l4 4',
  help: 'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  up: 'm6 15 6-6 6 6',
  back: 'm15 6-6 6 6 6',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
};
@Component({
  selector: 'cr-icon',
  template: `<svg
    width="19"
    height="19"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linejoin="round"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <path [attr.d]="paths[name]" />
  </svg>`,
  styles: [':host{display:inline-flex;flex:none}'],
})
export class Icon {
  @Input() name = '';
  paths = paths;
}

@Component({
  selector: 'cr-cover',
  template: `
    <svg viewBox="0 0 600 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path fill="currentColor" opacity=".5" d="M0 0h600v170H0z" />
      @if (variant() === 1) {
        <g fill="#ffe5bb">
          <circle cx="217" cy="84" r="58" />
          <path d="M90 29h14m-7-7v14M327 60h12m-6-6v12M164 18h7m-3.5-3v7" stroke="#ffe5bb" />
        </g>
        <path d="M0 60q90 0 181 40l61-18 40 8 78-43 100 29L600 0v170H0" fill="#322636" opacity=".5" />
        <path d="M0 99h124l25 16 55-4 35 6 47-30 50-4 22-25 70 9 23 22 149-4v85H0" fill="#292635" />
        <path
          d="M0 64h73v8h29v5h8v-8l13-18 12 18v29h21v20h17V97l10-13 9 13v23h60v-8h33V83l14-21 14 21v22h7V55l10-18 10 18v29h38V42l14-32 14 32v41h30V63l11-17 10 17v32h153v75H0z"
          fill="#211d2d"
        />
        <path
          stroke="#f3cfa6"
          stroke-dasharray="3 6"
          stroke-width="7"
          d="M115 77h17M288 89h10M316 67h11M376 56h17M376 71h17M432 78h12"
        />
        <path fill="#121321" d="M0 89l86-10 38 45 54 8h124l34-16 67 5 72-57 35 8 90-9v107H0" />
        <path d="M234 137l20-3-2 5 34 6-48 3 22 3-49 7 36-12-6-2 15-2z" fill="#ffd9ad" opacity=".38" />
      } @else if (variant() === 2) {
        <circle cx="308" cy="72" r="44" fill="#ffdfae" />
        <circle cx="308" cy="72" r="39" fill="#211d2d" />
        <path
          stroke="#ffe1c4"
          opacity=".6"
          fill="none"
          d="M52 53h186m150-6h130M160 20v18m-9-9h18M393 40v12m-6-6h12M305 5v17M255 72h-32M363 72h32M308 124v27M283 72h50m-25-26v52"
        />
        <path fill="#332739" d="M0 15l122 26 49 50 57-15 66 42 73-19 52-40 39 9 32-39 110-15v156H0z" />
        <path fill="#242231" d="M0 68l159 11 63 37 58 13 45 13 56-23 53-18 46-48 120-18v135H0z" />
        <path
          fill="#151621"
          d="M0 0h94l49 100 21-45 9 86 9-65 36 60 67 34H0M600 0H503l-47 104-20-48-16 79-17-32-27 33-61 34h285z"
        />
      } @else {
        <circle cx="393" cy="66" r="42" fill="#ffe1c4" />
        <g fill="none" stroke="#ffe1c4" opacity=".55">
          <circle cx="393" cy="66" r="52" />
          <circle cx="393" cy="66" r="56" />
          <path d="M110 22v16m-8-8h16M330 21v10m-5-5h10M500 44v14m-7-7h14M260 58h93m50-3h94M45 51h124" />
        </g>
        <path
          fill="#302432"
          opacity=".53"
          d="M0 50l75 34 37-21 22 9 72-50 60 61 45-21 56 32 70-24 15 10 87-63 61 33v120H0z"
        />
        <path
          fill="#272431"
          d="M0 66l90 42 58-13 84 29 64-32 26-3 4-42 10-18 10 18v34l17 5 13 16 44 8 60-43 20 4 100-47v146H0z"
        />
        <path fill="#ffdbad" d="M334 52h4v9h-4zM334 71h4v7h-4z" />
        <path fill="#151621" d="M0 78q106 60 190 55t110 37H0M600 72Q498 118 453 132t-109 38h256" />
        @for (x of trees; track x) {
          <path
            fill="#151621"
            [attr.transform]="
              'translate(' +
              x +
              ' ' +
              (130 - Math.abs(300 - x) * 0.15) +
              ') scale(' +
              (0.55 + (x % 7) / 8) +
              ')'
            "
            d="M0-40l-10 28h5L-15 9h6l-10 24h38L9 9h6L5-12h5z"
          />
        }
      }
    </svg>
    @if (item.coverUrl && broken !== item.coverUrl) {
      <img
        loading="lazy"
        referrerpolicy="no-referrer"
        [src]="item.coverUrl"
        (error)="broken = item.coverUrl"
        alt=""
      />
    }
  `,
  host: { '[style.color]': 'item.accentColor' },
  styles: [
    ':host{display:block;position:relative;background:#332731;overflow:hidden}img,svg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}',
  ],
})
export class Cover {
  @Input({ required: true }) item!: Chronicle;
  broken?: string;
  variant() {
    return Array.from(this.item.name).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 3;
  }
  trees = [0, 17, 38, 51, 71, 90, 107, 499, 520, 538, 557, 578, 598];
  Math = Math;
}
