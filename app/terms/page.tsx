import Link from 'next/link';
import ScreenHead from '@/components/ScreenHead';

export const metadata = { title: 'Terms · Progression League' };

const FCP = 'https://company.wizards.com/en/legal/fancontentpolicy';

/** Terms of service: a free fan project, plainly disclosed. Public, no sign-in needed. */
export default function TermsPage() {
  return (
    <div className="terms">
      <ScreenHead kicker="The small print" title="Terms" />

      <section>
        <h2>A fan project</h2>
        <p>
          Progression League is a free, non-commercial fan project made by a group of friends to run Magic: The Gathering
          progression leagues. It is not a business and is not affiliated with Wizards of the Coast, Hasbro, Scryfall or
          anyone else named on this site.
        </p>
        <p className="fcp">
          Progression League is unofficial Fan Content permitted under the <a href={FCP}>Fan Content Policy</a>. Not
          approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of
          the Coast LLC.
        </p>
      </section>

      <section>
        <h2>It’s free and makes no money</h2>
        <ul>
          <li>The site is free to use. There are no payments, subscriptions, paywalls, ads, sponsors or donations.</li>
          <li>Nothing on the site is for sale, and no one involved earns anything from it.</li>
          <li>
            It is meant to follow Wizards of the Coast’s <a href={FCP}>Fan Content Policy</a>. If something here doesn’t,
            it will be changed or taken down.
          </li>
        </ul>
      </section>

      <section>
        <h2>Made with generative AI</h2>
        <p>
          The site’s code, design, sounds and text were written with the help of generative AI tools, guided and checked
          by a person. Card images, card art and card names are not AI-generated: they are Wizards of the Coast’s, shown
          as they are.
        </p>
      </section>

      <section>
        <h2>Cards, art and data</h2>
        <ul>
          <li>
            Magic: The Gathering, card names, card images, card art, mana symbols and the rest of the game’s materials are
            property of Wizards of the Coast. The artist of any cropped art is credited where it’s shown.
          </li>
          <li>
            Card images, symbols and data come from <a href="https://scryfall.com">Scryfall</a>, used within their
            guidelines.
          </li>
          <li>
            The site doesn’t play games of Magic. Games are played elsewhere (in person or on other apps), and only their
            results are recorded here.
          </li>
        </ul>
      </section>

      <section>
        <h2>Your account and data</h2>
        <ul>
          <li>
            You sign in with an email link, Discord or Google. The site keeps what it needs to run your leagues: your
            sign-in email, the display name and picture you choose, your Customize settings, the packs you design, your
            pulls, decks and match results.
          </li>
          <li>
            If you sign in with Discord, the league’s Discord bot uses your Discord account to message you about your
            leagues (a new round, your pairings, a reminder to lock your deck, a result to confirm) and lets you
            report results from Discord. It only sends league messages, and only if you share a Discord server with it.
          </li>
          <li>
            Other players in your leagues see your name, picture, record, results, and (as each league’s rules allow)
            your collection and decks. Your email isn’t shown to other players.
          </li>
          <li>
            The site runs on Vercel (hosting) and Supabase (database and sign-in), and sends sign-in emails through an
            email service. Your data is never sold or shared for advertising.
          </li>
          <li>
            Your browser stores a sign-in cookie and a few settings (like Lite mode). There’s no tracking or analytics.
          </li>
          <li>To have your account and data deleted, ask the person who runs the site.</li>
        </ul>
      </section>

      <section>
        <h2>Using the site</h2>
        <ul>
          <li>Be decent to the people you play with. Report results honestly.</li>
          <li>Don’t put anything offensive or that isn’t yours to share in names, pack names or pictures.</li>
          <li>Don’t try to break, overload or get around the site’s rules (for example, to see other players’ cards early).</li>
          <li>Accounts or content that break these terms can be removed.</li>
        </ul>
      </section>

      <section>
        <h2>No guarantees</h2>
        <p>
          This is a hobby project, provided as it is. It may change, have bugs, lose data or go offline at any time, and
          leagues may be reset. Nothing here is legal advice. These terms may be updated; using the site after a change
          means you accept the new version.
        </p>
        <p className="muted">Last updated 13 December 2026.</p>
        <p>
          <Link href="/">← Back to the main menu</Link>
        </p>
      </section>
    </div>
  );
}
