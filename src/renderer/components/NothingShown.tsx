import { Link } from 'react-router-dom';
import { Message } from './ui/States';

/** On a source's page, when every section of it is hidden */
export default function NothingShown() {
  return (
    <Message
      title="Every section is hidden"
      action={
        <Link to="/settings" className="btn btn-primary">
          Open settings
        </Link>
      }
    >
      Choose there what the sources&apos; pages show. The search above still
      works.
    </Message>
  );
}
