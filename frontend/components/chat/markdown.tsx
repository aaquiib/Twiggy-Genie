/** The light markdown Genie writes: paragraphs, lists and bold. Never inserts raw HTML. */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="space-y-2 wrap-anywhere">
      {toBlocks(text).map((block, index) =>
        block.kind === "paragraph" ? (
          <p key={index}>
            <Bold text={block.text} />
          </p>
        ) : (
          <List key={index} block={block} />
        ),
      )}
    </div>
  );
}

type ListBlock = { kind: "list"; start: number | null; items: string[] };
type Block = { kind: "paragraph"; text: string } | ListBlock;

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*(\d+)[.)]\s+(.*)$/;

function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const line of text.split("\n")) {
    const bullet = BULLET.exec(line);
    const number = NUMBER.exec(line);
    const last = blocks.at(-1);

    if (bullet || number) {
      const item = bullet ? bullet[1] : number![2];
      const start = number ? Number(number[1]) : null;
      const sameList = last?.kind === "list" && (last.start === null) === (start === null);
      if (sameList) last.items.push(item);
      else blocks.push({ kind: "list", start, items: [item] });
    } else if (line.trim()) {
      const heading = /^#+\s+(.*)$/.exec(line);
      blocks.push({ kind: "paragraph", text: heading ? `**${heading[1]}**` : line });
    }
  }
  return blocks;
}

function List({ block }: { block: ListBlock }) {
  const items = block.items.map((item, index) => (
    <li key={index}>
      <Bold text={item} />
    </li>
  ));
  if (block.start === null) return <ul className="list-disc space-y-1 pl-5">{items}</ul>;
  return (
    <ol start={block.start} className="list-decimal space-y-1 pl-6">
      {items}
    </ol>
  );
}

/** Every second part between ** marks is bold, even while the closing mark is still on its way. */
function Bold({ text }: { text: string }) {
  return text
    .split("**")
    .map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part));
}
