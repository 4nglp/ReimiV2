import { useParams } from 'react-router-dom';
import ChatList from '../components/chat/ChatList';
import Conversation from '../components/chat/Conversation';
import Reports from '../components/chat/Reports';
import useLogIn from '../components/settings/useLogIn';
import { Message } from '../components/ui/States';
import { stopSignIn } from '../lib/cloud';
import { cloudUser } from '../lib/store';

/** What is said to everyone, and between two friends */
export default function Chat({ reports = false }: { reports?: boolean }) {
  const name = useParams().username?.toLowerCase() ?? '';
  const user = cloudUser.use();
  const { waiting, start } = useLogIn();

  if (!user || user.expired) {
    return (
      <div className="mx-auto max-w-[1240px] px-8 pt-6">
        <h1 className="text-4xl font-bold tracking-[-0.02em]">Chat</h1>
        <Message
          title="Log in to chat"
          action={
            <button
              type="button"
              data-tour="chat-login"
              className="btn btn-primary"
              onClick={waiting ? stopSignIn : start}
            >
              {waiting ? 'Cancel' : 'Log in with Google'}
            </button>
          }
        >
          {waiting
            ? 'Go on in your browser.'
            : 'Talk with everyone who uses Reimi, or with a friend in private.'}
        </Message>
      </div>
    );
  }
  return (
    // Under the top bar, as it is here that things scroll and not the page
    <div className="flex h-[calc(100vh-64px)]">
      <ChatList />
      {reports ? <Reports /> : <Conversation key={name} name={name} />}
    </div>
  );
}
