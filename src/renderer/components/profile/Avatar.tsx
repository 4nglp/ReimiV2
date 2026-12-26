import Cover from '../ui/Cover';

/** The picture of whoever uses the app, or the first letter of their name */
export default function Avatar({
  src = '',
  name,
  className = '',
}: {
  src?: string;
  name: string;
  className?: string;
}) {
  return (
    <Cover
      key={src}
      src={src}
      title={[...name.trim()][0]?.toUpperCase() ?? ''}
      eager
      // Pictures of characters are tall, with the face at the top.
      className={`[&_bdi]:font-semibold [&_img]:object-top ${className}`}
    />
  );
}
