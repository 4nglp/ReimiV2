import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Message } from '../components/ui/States';
import { join } from '../lib/together';

/** Where an invitation leads: on to what the others have open */
export default function TogetherPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [problem, setProblem] = useState('');
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let active = true;
    setProblem('');
    const go = async () => {
      const found = await join(id);
      if (!active) return;
      if ('problem' in found) setProblem(found.problem);
      else navigate(found.path, { replace: true, state: found.state });
    };
    go().catch(console.error);
    return () => {
      active = false;
    };
  }, [id, turn, navigate]);

  if (!problem) {
    return (
      <p role="status" className="px-8 pt-10 text-muted">
        Joining
      </p>
    );
  }
  const isOver = problem === 'over';
  return (
    <div className="px-8">
      <Message
        title={isOver ? 'This is over' : "You couldn't join"}
        action={
          isOver ? (
            <Link to="/people" className="btn btn-primary">
              Your friends
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setTurn(turn + 1)}
            >
              Try again
            </button>
          )
        }
      >
        {isOver
          ? 'Nobody is there any more. Ask them for another invitation.'
          : problem}
      </Message>
    </div>
  );
}
