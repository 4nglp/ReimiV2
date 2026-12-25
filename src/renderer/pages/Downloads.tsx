import { Link } from 'react-router-dom';
import { Message } from '../components/ui/States';

export default function Downloads() {
  return (
    <div className="px-8 pb-16 pt-6">
      <h1 className="font-heading text-3xl font-semibold">Downloads</h1>
      <Message
        title="Downloads aren't available yet"
        action={
          <Link to="/atsumaru" className="btn btn-quiet">
            Browse manga
          </Link>
        }
      >
        Chapters you save for offline reading will show up here once this
        feature exists.
      </Message>
    </div>
  );
}
