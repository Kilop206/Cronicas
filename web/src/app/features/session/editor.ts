import { Component, Input, Output, EventEmitter } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'cr-prose',
  template: ` <article class="prose">
    @for (line of lines; track $index) {
      @switch (line.type) {
        @case ('heading') {
          <h3>{{ line.value }}</h3>
        }
        @case ('quote') {
          <blockquote>{{ line.value }}</blockquote>
        }
        @case ('check') {
          <label><input type="checkbox" disabled [checked]="line.checked" />{{ line.value }}</label>
        }
        @case ('list') {
          <ul>
            <li>{{ line.value }}</li>
          </ul>
        }
        @case ('table') {
          <table>
            <tbody>
              @for (row of line.rows; track $index) {
                <tr>
                  @for (cell of row; track $index) {
                    <td>{{ cell }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        }
        @default {
          <div>
            @for (part of line.value.split('**'); track $index) {
              @if ($odd) {
                <strong>{{ part }}</strong>
              } @else {
                {{ part }}
              }
            }
          </div>
        }
      }
    }
  </article>`,
  styles: [
    `
      .prose {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        line-height: 1.65;
        font: 17px/1.65 var(--font-editorial);
        margin: 14px 0;
      }
      .prose div {
        min-height: 1em;
      }
      h3 {
        font-size: 21px;
        margin: 12px 0 4px;
      }
      ul {
        margin: 0;
      }
      blockquote {
        margin: 8px 0;
        border-left: 3px solid var(--gold);
        padding-left: 16px;
        color: var(--muted);
      }
      table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
      }
      td {
        border: 1px solid var(--border);
        padding: 6px;
      }
    `,
  ],
})
export class Prose {
  lines: { type: string; value: string; checked: boolean; rows: string[][] }[] = [];
  @Input() set body(text: string) {
    this.lines = [];
    for (const line of text.split('\n')) {
      const prefix = /^(# |> |- \[[ xX]\] |- |\|)/.exec(line)?.[0] || '';
      const type =
        prefix === '# '
          ? 'heading'
          : prefix === '> '
            ? 'quote'
            : prefix === '- '
              ? 'list'
              : prefix === '|'
                ? 'table'
                : prefix
                  ? 'check'
                  : 'text';
      const value = line.slice(prefix.length);
      const cells = value.replace(/\|$/, '').split('|').slice(0, 12);
      const prev = this.lines.at(-1);
      if (type === 'table' && prev?.type === 'table') prev.rows.push(cells);
      else this.lines.push({ type, value, checked: /x/i.test(prefix), rows: [cells] });
    }
  }
}

@Component({
  selector: 'cr-editor',
  imports: [FormsModule, Prose],
  template: ` <div class="cr-actions" role="group" aria-label="Formatação">
      @for (t of tools; track t[0]) {
        <button class="chip" type="button" (click)="insert(area, t[1], t[2] || '')">{{ t[0] }}</button>
      }
      <button class="chip" type="button" [attr.aria-pressed]="preview" (click)="preview = !preview">
        Prévia
      </button>
    </div>
    <label
      >Conteúdo<textarea
        #area
        [ngModel]="body"
        [ngModelOptions]="{ standalone: true }"
        (ngModelChange)="bodyChange.emit($event)"
        name="body"
        rows="11"
        maxlength="40000"
      ></textarea>
    </label>
    @if (preview) {
      <cr-prose [body]="body" />
    }`,
})
export class Editor {
  @Input() body = '';
  @Output() bodyChange = new EventEmitter<string>();
  preview = false;
  tools = [
    ['Título', '# '],
    ['Negrito', '**', '**'],
    ['Lista', '- '],
    ['Tarefa', '- [ ] '],
    ['Citação', '> '],
    ['Tabela', '| Coluna | Valor |\n|  |  |'],
  ];
  insert(el: HTMLTextAreaElement, start: string, end: string) {
    const a = el.selectionStart,
      b = el.selectionEnd;
    const prefix = !end && a && el.value[a - 1] !== '\n' ? '\n' + start : start;
    if (el.value.length + prefix.length + end.length > 40000) return;
    el.setRangeText(prefix + el.value.slice(a, b) + end, a, b, 'end');
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.focus();
    el.setSelectionRange(a + prefix.length, b + prefix.length);
  }
}
