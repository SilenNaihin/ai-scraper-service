interface StringCellProps {
  content: string;
}

export default function StringCell({ content }: StringCellProps) {
  // Function to convert markdown-style lists to bullet points
  const formatContent = (text: string) => {
    // Split by lines and check if we have list items
    const lines = text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line);

    // Check if this looks like a markdown list (multiple lines starting with -)
    const isMarkdownList =
      lines.length > 1 && lines.every((line) => line.startsWith('- '));

    if (isMarkdownList) {
      return (
        <ul className="list-disc list-inside space-y-1">
          {lines.map((line, index) => (
            <li key={index} className="text-sm">
              {line.substring(2)} {/* Remove the "- " prefix */}
            </li>
          ))}
        </ul>
      );
    }

    // For non-list content, just return the text with line breaks preserved
    return text.split('\n').map((line, index) => (
      <span key={index}>
        {line}
        {index < text.split('\n').length - 1 && <br />}
      </span>
    ));
  };

  // Check if content is a markdown list to determine text alignment
  const lines = content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line);
  const isMarkdownList =
    lines.length > 1 && lines.every((line) => line.startsWith('- '));

  return (
    <div
      className={`max-h-[80px] inset-0 flex items-start justify-center px-2 py-2 max-w-96 overflow-auto ${
        isMarkdownList ? '' : 'text-center'
      }`}
    >
      {formatContent(content)}
    </div>
  );
}
