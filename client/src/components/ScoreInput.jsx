export default function ScoreInput({ value, onChange }) {
  return (
    <div className="score-buttons">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
        <button
          key={n}
          type="button"
          className={`score-btn${value === n ? ' selected' : ''}`}
          data-score={n}
          onClick={() => onChange(n)}
          aria-label={`Score ${n}`}
          aria-pressed={value === n}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
