// The "how do you know that?" answer that sits under every figure.
export default function Explain({ children, question = 'How is this worked out?' }) {
  return (
    <details className="explain">
      <summary>{question}</summary>
      <div>{children}</div>
    </details>
  );
}
