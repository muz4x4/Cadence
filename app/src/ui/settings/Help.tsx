import { type ReactNode, useRef, useState } from 'react';
import controls from '../common/controls.module.css';
import { TermsLink } from '../common/TermsLink';
import { Fold } from '../sidebars/Fold';
import styles from './Help.module.css';
import { Licences } from './Licences';

/**
 * Only what the screens can't explain by themselves. Her own buttons are in bold, worded as they appear.
 * A menu of the topics is near the top, and the way back to it is always in reach.
 */
export function Help() {
  const menu = useRef<HTMLElement>(null);
  const [showsLicences, setShowsLicences] = useState(false);
  const planPage = <b>Settings → Plan, Google Drive and backups</b>;
  const topics: [title: string, content: ReactNode][] = [
    [
      'Getting started',
      <>
        <p>Do this on each device.</p>
        <ol>
          <li>
            On an iPhone or iPad, first put Cadence on your home screen. Open it in Safari, tap the Share
            button (it may be behind the three dots), then <b>Add to Home Screen</b>. From then on, open it
            from that icon, because Safari keeps a separate copy.
          </li>
          <li>
            Press <b>Switch plan</b> at the top, then <b>Real plan</b>. The Demo banner goes away.
          </li>
          <li>
            Go to {planPage} and press <b>Connect Google Drive</b>. Use the same Google account on every
            device, and allow what Google asks.
          </li>
          <li>
            Wait for the green <b>Synced</b> light at the top.
          </li>
        </ol>
      </>,
    ],
    [
      'Demo plan and Real plan',
      <>
        <ul>
          <li>
            <b>The Demo plan is for practice.</b> Try anything. Everyone has their own, so nobody can affect
            yours.
          </li>
          <li>
            <b>The Real plan is your actual work.</b> Only you can change it. People you share it with can
            look but not change anything.
          </li>
          <li>
            <b>Nothing passes between the two.</b> Each has its own file in Google Drive and its own backups.
          </li>
        </ul>
        <p>To change plans, go to {planPage}.</p>
      </>,
    ],
    [
      'Syncing, and working offline',
      <>
        <p>
          Every change is saved on your device first, then sent to your Google Drive. Your other devices pick
          it up from there within seconds, while Cadence is open on them.
        </p>
        <h4>The light at the top</h4>
        <ul>
          <li>
            <b>Green:</b> everything is in your Google Drive.
          </li>
          <li>
            <b>Amber:</b> your changes are on their way.
          </li>
          <li>
            <b>Red:</b> press it to sign in again, or to see what’s wrong.
          </li>
          <li>
            <b>Grey, Offline:</b> keep working. Your changes are safe on this device.
          </li>
          <li>
            <b>Grey, Connect:</b> this device isn’t connected, so its plan isn’t in Google Drive.
          </li>
        </ul>
        <h4>Offline or in aeroplane mode</h4>
        <ol>
          <li>Cadence still opens, and you can add, move and change things as usual.</li>
          <li>
            When you’re back online, open Cadence and wait for green. Your changes aren’t sent while it’s
            closed.
          </li>
          <li>
            Changes from two devices are joined together, even in the same item. If you changed the same
            detail on both, such as the title, the later change is kept.
          </li>
        </ol>
      </>,
    ],
    [
      'Backups',
      <>
        <h4>When they’re made</h4>
        <ul>
          <li>
            <b>On this device:</b> about every 5 minutes while you’re making changes, and just before a
            restore.
          </li>
          <li>
            <b>In Google Drive:</b> one a day, on days you open Cadence and it syncs. It’s updated about every
            half hour as you work. Each day is kept for a month, then one a month for about six months.
          </li>
          <li>
            <b>When you press Back up now:</b> one in each place. The last 20 of these are kept.
          </li>
        </ul>
        <h4>Restore one</h4>
        <ol>
          <li>Go to {planPage} and scroll to Backups.</li>
          <li>
            Press <b>Restore…</b> beside the day and time you want. You’ll see how much is in it before
            anything changes.
          </li>
          <li>
            Press <b>Restore this backup</b>. It replaces the whole plan on all your devices, including
            anything you’ve added since.
          </li>
        </ol>
        <p>
          Your plan is backed up just before that. To go back, restore the one marked “before a restore or
          reset”.
        </p>
        <h4>Copies with the people you share with</h4>
        <p>
          If you share your plan, the other person’s Google Drive also gets a copy, but only on days when they
          open it. That may not be often, so use your own backups first.
        </p>
        <p>
          If yours are gone, ask them to email you a copy. Save the file on your device, then choose it with{' '}
          <b>Restore from a file…</b> under Backups. There’s no need to unzip it.
        </p>
      </>,
    ],
    [
      'Where your plan is kept',
      <>
        <p>
          In this browser’s storage on your device and, once connected, in your own Google Drive. There is no
          other server, and nobody else can see your plan unless you share it.
        </p>
        <p>
          Clearing the browser’s data, deleting the Cadence icon or losing the device removes the copy on that
          device, with its backups. Connect Google Drive again to get back everything that had synced.
        </p>
        <p>
          It can hold far more than you’re likely to enter. A plan with hundreds of items takes less room than
          one photo, and its backups are smaller still. Browsers can clear a plan that hasn’t been opened for
          a while, so keep Google Drive connected.
        </p>
      </>,
    ],
    [
      'If something looks wrong',
      <>
        <p>Try these in order.</p>
        <ol>
          <li>
            Don’t clear your browser’s data or delete the Cadence icon. Changes that haven’t synced are only
            on that device.
          </li>
          <li>
            If you’ve just changed something, press <b>Undo</b> at the top.
          </li>
          <li>
            If items are missing, press <b>Workspace</b> in the menu to turn off all filters. Then look under{' '}
            <b>Archived</b> in Settings.
          </li>
          <li>
            If your other device shows something different, check that both are on the <b>Real plan</b> and
            both lights are green.
          </li>
          <li>Still wrong? Restore a backup.</li>
        </ol>
      </>,
    ],
    [
      'Share your plan with someone',
      <>
        <p>They can then see your plan and keep a copy of it, but can’t change it.</p>
        <ol>
          <li>
            Open Google Drive, using the account that Cadence is connected to, and find{' '}
            <b>Cadence – Real plan.json</b>.
          </li>
          <li>
            Press <b>Share</b> and enter their email address.
          </li>
          <li>
            Change the access to <b>Viewer</b>, then send it.
          </li>
        </ol>
        <p>
          Share only that file. To stop sharing, open <b>Share</b> again and remove them.
        </p>
      </>,
    ],
    [
      'Licences and terms',
      <>
        <p>
          Use at your own risk. <TermsLink />
        </p>
        <Fold
          title="Licences of the software inside this app"
          isOpen={showsLicences}
          onToggle={() => setShowsLicences(!showsLicences)}
        >
          <Licences />
        </Fold>
      </>,
    ],
  ];
  const menuButton = (
    <button type="button" className={controls.button} onClick={() => menu.current?.scrollIntoView()}>
      ☰ Menu
    </button>
  );

  return (
    <div>
      <p className={styles.about}>
        <b>Multi-campus communications management.</b> Plan posts, emails, events and projects on one
        timeline, for any organisation with more than one campus.
      </p>
      <nav className={styles.menu} aria-label="Help menu" ref={menu}>
        <h3>Menu</h3>
        {topics.map(([title], index) => (
          <button
            key={title}
            type="button"
            className={controls.button}
            onClick={() => document.getElementById(`help-${index}`)?.scrollIntoView()}
          >
            {title}
          </button>
        ))}
      </nav>
      {topics.map(([title, content], index) => (
        <section key={title} id={`help-${index}`} className={styles.topic} aria-label={title}>
          <header>
            <h3>{title}</h3>
            {menuButton}
          </header>
          {content}
        </section>
      ))}
      <div className={styles.float}>
        {menuButton}
        <button
          type="button"
          className={controls.primary}
          onClick={() => menu.current?.closest('dialog')?.scrollTo(0, 0)}
        >
          ↑ Top
        </button>
      </div>
    </div>
  );
}
