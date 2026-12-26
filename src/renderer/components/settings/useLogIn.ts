import { useState } from 'react';
import { say } from '../ui/Toast';
import { OtherAccount, logIn } from '../../lib/sync';

/** Logs in to Reimi's own account, in the browser */
export default function useLogIn() {
  const [waiting, setWaiting] = useState(false);
  const start = async () => {
    setWaiting(true);
    try {
      const name = await logIn();
      if (name) say(`Logged in as ${name}`);
    } catch (error) {
      console.error(error);
      say(
        error instanceof OtherAccount
          ? 'Changes here belong to the last account. Log in to that one first.'
          : "Couldn't log in. Try again in a minute.",
      );
    }
    setWaiting(false);
  };
  return { waiting, start };
}
