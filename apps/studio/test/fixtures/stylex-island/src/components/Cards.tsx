import * as stylex from '@stylexjs/stylex';

const styles = stylex.create({
  compact: { padding: 8, backgroundColor: '#e5eefc' },
  roomy: { padding: 20 },
});

export default function Cards() {
  return (
    <section aria-label="Cards">
      {['First card', 'Second card'].map((label) => (
        <article key={label} data-flow-builder-stylex="src/components/Cards.tsx#styles.compact" {...stylex.props(styles.compact)}>
          {label}
        </article>
      ))}
    </section>
  );
}
