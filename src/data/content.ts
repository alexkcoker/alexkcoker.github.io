/**
 * Single source of truth for page content, mirroring the original site exactly.
 *
 * `media` describes the left/right column of each card:
 *   - { type: 'video', src }  -> responsive YouTube embed
 *   - { type: 'image', src, alt }
 *   - { type: 'slideshow', images: [{ src, alt }] }
 *   - undefined -> text-only card (no media column)
 */

/**
 * A labeled block within a `segments` card: a video + image pair, or a pair of
 * synchronized side-by-side clips (real vs sim).
 */
export interface MediaSegment {
  heading: string;
  /** Optional paragraph shown under the heading, above the media. */
  body?: string;
  video?: { src: string; poster?: string; caption?: string; aspect?: string };
  image?: { src: string; alt: string; caption?: string };
  synced?: {
    left: { label: string; src: string; poster?: string };
    right: { label: string; src: string; poster?: string };
    caption?: string;
  };
}

export type CardMedia =
  | { type: 'video'; src: string; title: string }
  | { type: 'image'; src: string; alt: string }
  | { type: 'slideshow'; images: { src: string; alt: string }[] }
  // A single self-hosted MP4 demo, full width, with an optional caption.
  | {
      type: 'single-video';
      video: { src: string; poster?: string; aspect?: string };
      caption?: string;
    }
  // Featured project media: a playable MP4 plus an image slideshow.
  | {
      type: 'showcase';
      video?: { src: string; poster?: string; aspect?: string };
      videoCaption?: string;
      imagesCaption?: string;
      /** Reserved spot (dashed tile) for media not yet provided, e.g. on-robot footage. */
      placeholder?: string;
      images: { src: string; alt: string }[];
    }
  // Multiple labeled sub-sections within one featured card.
  | { type: 'segments'; segments: MediaSegment[] };

export interface CardItem {
  /** Optional — omit for media-only cards (e.g. a lab photo strip). */
  title?: string;
  /** Paragraph body. Omit when using `bullets`. */
  body?: string;
  /** Turns one phrase inside `body` into a link (see TextWithLink). */
  bodyLink?: { text: string; href: string };
  bullets?: string[];
  /** Publication author list, in order. `self: true` bolds that author. */
  authors?: { name: string; self?: boolean }[];
  /**
   * Publication venue and review status. Word this so it can never read as
   * accepted while a paper is still under review.
   */
  venue?: string;
  media?: CardMedia;
  /** Mirrors the original `.card-reverse` asymmetric layout. */
  reverse?: boolean;
  /**
   * Full-width layout: media spans the card top, content below. Used for
   * flagship project cards whose media (video + slideshow) needs real estate.
   */
  featured?: boolean;
  /** Optional link to the project's public source repo. */
  repoUrl?: string;
  /** Link text for repoUrl. Defaults to "View source on GitHub". */
  repoLabel?: string;
  /**
   * Several labelled links rendered as a row — e.g. a paper and its videos.
   * Takes precedence over `repoUrl`/`repoLabel`, which stay for single-link cards.
   */
  links?: { label: string; href: string }[];
  /** Doubles the media column width (360px instead of 180px) on a standard (non-featured) card. */
  wideMedia?: boolean;
  /**
   * Date or date range for this project (e.g. "Oct. 2025 – Present"). Omitted
   * (rather than guessed) when the exact date isn't known yet — see
   * TODO-CONTENT.md for the list of projects still missing one.
   */
  dateRange?: string;
  /** At-a-glance project metadata, rendered as real structure (not a middle-dot string). */
  meta?: {
    role?: string;
    /** Free text, but "Deployed on hardware" / "Simulation only" / "In progress" get a status dot. */
    status?: string;
    stack?: string[];
  };
  /** One-line "My contribution:" statement — only for collaborative/lab-based work. */
  contribution?: string;
  /** Talks/presentations pulled out as their own labelled entries (e.g. for the Sandia entry). */
  talks?: string[];
}

export interface Section {
  id: string;
  heading: string;
  /** Optional lead paragraph shown under the heading, above the cards. */
  intro?: string;
  cards: CardItem[];
}

export const hero = {
  name: 'Alex Coker',
  /** One-line title under the name in the sidebar. */
  title: 'ME undergrad · Safe learning-based control',
  // Short positioning line under the name. Also used verbatim as the site's
  // meta/OG/Twitter description (see layout.tsx) so the two can't drift out of
  // sync. Deliberately kept free of the biographical detail in `about.bio`
  // below — the two used to repeat each other almost word for word.
  tagline:
    'Safe, learning-based control for legged robots — control barrier functions, reachability, and hardware deployment on the Unitree Go2.',
};

// Facts below are drawn from Alex's CV (the version supplied 2026-08-30,
// confirmed as authoritative over the older PDF previously in the repo).
//
// This single paragraph replaced three near-identical blurbs that used to open
// the page (hero tagline, this bio, and a separate "Research Direction" block).
export const about = {
  headshot: 'assets/images/headshot.jpg',
  bio: 'B.S. in Mechanical Engineering at the University of New Mexico (expected Spring 2027) and an undergraduate researcher in the Learning and Control Lab under Prof. Leilei Cui. My work layers formal safety guarantees onto learned locomotion policies for legged robots, combining control barrier functions, MPPI, and Hamilton-Jacobi reachability to keep high-performance learned controllers provably safe — carried from simulation through to hardware on a Unitree Go2 quadruped.',
};

export const contact = {
  emailUser: 'acoker',
  emailDomain: 'unm.edu',
  github: 'https://github.com/alexkcoker',
  linkedin: 'https://linkedin.com/in/alexkcoker',
  // TODO(alex): add an ORCID iD here once you have one.
  cvPath: 'assets/cv/alex-coker-cv.pdf',
  /** One line on /contact about what you're open to. Empty hides it. */
  openTo:
    'Open to PhD positions for Fall 2027, summer 2027 research internships in safe learning-based control and legged robots, and robotics and controls engineering roles.',
};

/**
 * Highlighted box on the home page, under the bio. `enabled: false` hides it.
 * A button is either a link (`href`, site paths are basePath-prefixed) or
 * `email: true`, which renders the obfuscated mailto link.
 */
export const callout: {
  enabled: boolean;
  text: string;
  buttons?: ({ label: string; href: string } | { label: string; email: true })[];
} = {
  enabled: true,
  text: 'I’m applying to PhD programs in robotics and controls for Fall 2027, and I’m also seeking summer 2027 research internships.',
  buttons: [
    { label: 'Download CV', href: '/' + contact.cvPath },
    { label: 'Email me', email: true },
  ],
};

/**
 * Short, dated highlights for the home page's news list. Newest first; the
 * home page shows the first 5 and folds the rest behind "See all updates".
 */
export const updates: {
  date: string;
  text: string;
  /** Trailing link rendered after the text. */
  url?: string;
  linkLabel?: string;
  /** Turns one phrase inside `text` into a link (see TextWithLink). */
  inlineLink?: { text: string; href: string };
}[] = [
  {
    date: 'Nov. 2026',
    text: 'Won 2nd Place Best Paper at the 2026 Southwest Robotics Symposium (ASU) for Exact-Safe MPPI, presented as a talk and a poster.',
    inlineLink: { text: 'Exact-Safe MPPI', href: '/publications/' },
  },
  {
    date: 'Oct. 2026',
    text: 'Submitted my first paper, Exact-Safe MPPI, to ACC 2027 (with Prof. Leilei Cui).',
    inlineLink: { text: 'Exact-Safe MPPI', href: '/publications/' },
  },
  {
    date: 'Sept. 2026',
    text: 'Presented at PVQAT TG10 (Junction Box Connectors), the international task group on PV connector durability and reliability.',
    url: 'https://www.pvqat.org/project-status/task-group-10',
    linkLabel: 'PVQAT TG10',
  },
  {
    date: 'Aug. 2026',
    text: 'Received the Sandia Thunderbird Award (Courageous) for internship performance.',
  },
  {
    date: 'Oct. 2025',
    text: 'Joined the Learning and Control Lab at UNM (advisor: Prof. Leilei Cui), starting the CBF safety filter work on the Go2.',
  },
  {
    date: 'June 2025',
    text: 'Started as a Mechanical Engineering Intern at Sandia National Laboratories, PV Reliability Group.',
  },
  // TODO(alex): add dated entries for more recent milestones (the LiDAR
  // perception update to the CBF filter, starting the Agile-But-Safe Go2
  // port) once you can confirm when they happened.
];

/** Copy for the interactive CBF sandbox (src/components/CbfSandbox.tsx) on the home page. */
export const playground = {
  id: 'playground',
  heading: 'Try it: CBF Safety Filter',
  intro:
    'Drag the goal and watch the robot get there. The blue wash is the safe set at the robot’s current velocity: every spot from which it could still brake before hitting something. It stretches ahead of the robot as it speeds up and shrinks back as it slows. Switch to the penalty approach to see what happens without a filter.',
  disclaimer:
    'A simplified 2D double-integrator model that illustrates the idea. It is not the controller running on the Go2.',
  /** Caption under the composition toggle in the Advanced panel. */
  compositionCaption:
    'Soft-min smooths the barriers together but underestimates the true minimum by up to ln(2)/κ when two of them tie, as on the two walls of a gap. On the Narrow gap course that is enough to shut the gap at the default κ. This is the effect studied in my Exact-Safe MPPI paper.',
  /** Under the Safety toggle. Checked in sim: PD + low-weight penalty clips obstacles; MPPI + penalty didn't, even at v_max 3.5 on tight courses. */
  safetyCaption:
    'With go-to-goal, a low penalty weight clips obstacles; with MPPI, a tuned penalty avoids them here. The difference: a CBF guarantees safety, while a penalty only discourages collisions.',
  /** Under the Nominal controller toggle. */
  nominalCaption:
    'With the CBF on, MPPI is filtered twice: every sampled rollout runs through the filter while planning, and the chosen command is filtered again before it is applied.',
};

export interface Publication {
  title: string;
  /** In order. `self: true` bolds that author. */
  authors: { name: string; self?: boolean }[];
  /**
   * Venue and review status. Word this so it can never read as accepted
   * while a paper is still under review.
   */
  venue: string;
  /** Year used for grouping on /publications (and in the BibTeX entry). */
  year: number;
  abstract: string;
  /** arXiv identifier, e.g. "2610.07369". Drives the @misc BibTeX entry. */
  arxiv?: string;
  links: { label: string; href: string }[];
  /** Poster thumbnail (opens full-size in the lightbox) and optional PDF. */
  poster?: { image: string; alt: string; pdf?: string };
}

/** /publications, newest first. */
export const publications: Publication[] = [
  {
    title: 'Exact-Safe MPPI: Safety-Aware Sampling with Nonsmooth Control Barrier Functions',
    authors: [{ name: 'Alexander Coker', self: true }, { name: 'Leilei Cui' }],
    venue:
      'Submitted to the 2027 American Control Conference (ACC) · under review. Presented at the 2026 Southwest Robotics Symposium (SWRS) — 2nd Place Best Paper.',
    // The preprint was posted to arXiv on 2026-10-05; the ACC submission
    // itself remains under review.
    year: 2026,
    abstract:
      'MPPI plans by sampling many candidate trajectories, but nothing in it enforces safety. The usual way to combine several control barrier functions — blending them into one smooth “soft minimum” — quietly shrinks the set of states the planner is allowed to use, and can close off a gap the robot could legitimately fit through; sampling more trajectories never recovers it. This work composes the barriers using their exact minimum instead, enforcing every nearly-active safety constraint together in a small optimization solved during both planning and execution, and confirms in simulation the predicted ln 2 threshold below which the smoothed approach fails to find the gap.',
    arxiv: '2610.07369',
    links: [
      { label: 'arXiv:2610.07369', href: 'https://arxiv.org/abs/2610.07369' },
      { label: 'Videos', href: 'https://github.com/lc-lab25/Exact-Safe-MPPI' },
    ],
    // The 48×36 in poster presented at SWRS 2026.
    poster: {
      image: 'assets/images/exact_safe_mppi_poster.jpg',
      alt: 'Exact-Safe MPPI conference poster: the problem with soft-min barrier composition, the exact-minimum safety filter pipeline, and simulation and quadruped hardware results through a narrow gap.',
      pdf: 'assets/papers/exact-safe-mppi-poster.pdf',
    },
  },
];

/** /projects: independent projects outside the lab. */
export const otherProjects: Section = {
  id: 'projects',
  heading: 'Projects',
  intro:
    'Independent projects outside the lab, spanning reinforcement learning, spacecraft attitude control, and from-scratch hardware control.',
  cards: [
    {
      title: 'Autonomous Drone Search-and-Sample RL Controller',
      body: 'Trained a PPO policy (Stable-Baselines3, on gym-pybullet-drones) to fly a simulated quadrotor across an unknown planetary-analog patch of terrain, searching for candidate biosignature sites with a continuous "metal detector" style sensor and navigating to collect them under a finite battery and time budget — while learning to recognize and abandon decoy sites that read as promising but are dead ends. Benchmarked against classical lawnmower-sweep, gradient-follower, and random-walk baselines: the trained policy detects more targets per episode than every baseline, and a hybrid controller (RL search, handing off to lawnmower-style homing on detection) collects more of what it finds.',
      featured: true,
      repoUrl: 'https://github.com/alexkcoker/rl-drone',
      media: {
        type: 'showcase',
        video: {
          src: 'assets/videos/rl_drone_hybrid.mp4',
          poster: 'assets/images/rl_drone_poster.jpg',
        },
        videoCaption:
          'Hybrid policy (RL search + lawnmower-style homing) searching and collecting a biosignature candidate',
        imagesCaption: 'Evaluation results vs. classical and random baselines',
        images: [
          {
            src: 'assets/images/rl_drone_targets_per_episode.png',
            alt: 'Bar chart comparing mean targets detected and collected per episode across the RL-trained, lawnmower, hybrid, random-walk, and gradient-follower policies.',
          },
          {
            src: 'assets/images/rl_drone_training_curve.png',
            alt: 'PPO training curve showing mean evaluation reward climbing past the random-walk and gradient-follower baselines over training.',
          },
          {
            src: 'assets/images/rl_drone_search_efficiency.png',
            alt: 'Bar chart comparing real-detection search efficiency between the RL policy pre- and post-handoff and the lawnmower sweep.',
          },
        ],
      },
    },
    {
      title: 'Keeping a Small Satellite Pointed at a Moving Target',
      body: 'A simulation of a shoebox-sized satellite — a 6U CubeSat — that has to keep its instrument aimed at a target while both it and the target are moving. The satellite turns itself using spinning flywheels called reaction wheels, and the question was whether ordinary small-satellite hardware is precise enough to stay on target within a tenth of a degree, about the width of a credit card seen from 50 metres away. Tracking fixed points on the ground across three overhead passes, it held that accuracy with roughly 2.5 times the margin it needed. The harder test was aiming at another satellite instead of the ground — a crossing encounter 96 km away at 6.95 km/s. That is where the hardware ran out of room: the flywheels reached their maximum spin and briefly could not correct any further, and the aim drifted outside the requirement for a moment.',
      featured: true,
      media: {
        type: 'single-video',
        video: {
          src: 'assets/videos/satellite_intersat_encounter.mp4',
          poster: 'assets/images/satellite_intersat_poster.jpg',
        },
        caption:
          'Inter-satellite tracking: the ADCS momentarily exceeds the 0.1° pointing requirement during a 6.95 km/s crossing encounter — the one scenario where the design’s margin runs out.',
      },
    },
    {
      title: 'Custom Robotic Arm — Learned From Scratch',
      body: 'An old desktop robotic arm with no surviving vendor SDK, starter code, or instruction manual. Its control scheme, joint mapping, and command interface all had to be learned from scratch by testing and probing the hardware directly. Wired it to a custom driver/controller board and built a control pipeline from nothing to get it moving reliably through a sequence of manipulation motions.',
      wideMedia: true,
      media: {
        type: 'single-video',
        video: {
          src: 'assets/videos/robot_arm_demo.mp4',
          poster: 'assets/images/robot_arm_demo_poster.jpg',
          aspect: 'aspect-[1290/1080]',
        },
        caption: 'The arm running its from-scratch control pipeline.',
      },
    },
  ],
};

/** /research: lab work. */
export const research: Section = {
  id: 'research',
  heading: 'Research',
  // No intro paragraph here: it restated the lab/advisor line from the bio
  // above and then summarised the three cards that follow it.
  cards: [
    {
      title: 'Porting Agile But Safe to the Unitree Go2',
      body: 'Working to recreate Agile But Safe (ABS) — a framework that pairs a high-speed agile locomotion policy with a learned reach-avoid safety value network and a recovery policy, letting a legged robot navigate cluttered environments at speed without colliding with obstacles. The original codebase targets the Unitree Go1 and has no existing Go2 port, so this project is building one from scratch. Current progress: training the base position-tracking locomotion policy on the Go2’s model in simulation over rough, obstacle-scattered terrain — the foundation the agile and safety policies still need to be trained on top of.',
      featured: true,
      repoUrl: 'https://agile-but-safe.github.io/',
      repoLabel: 'View original ABS project',
      media: {
        type: 'single-video',
        video: {
          src: 'assets/videos/go2_pos_rough.mp4',
          poster: 'assets/images/go2_pos_rough_poster.jpg',
        },
        caption: 'Early, rough-terrain training of the Go2 locomotion policy — still a work in progress.',
      },
    },
    {
      title: 'Control Barrier Function Safety Filter on the Unitree Go2',
      dateRange: 'Oct. 2025 – Present',
      body: 'Recreated Ames-style Control Barrier Functions as a safety filter wrapping the Go2’s reinforcement-learning locomotion policy: the CBF minimally edits the velocity command so the robot’s body cannot enter a keep-out zone, while the learned policy handles low-level tracking.',
      featured: true,
      repoUrl: 'https://github.com/alexkcoker/go2-cbf',
      media: {
        type: 'segments',
        segments: [
          {
            heading: 'In Simulation',
            body: 'Prototyped the filter as a closed-form, single-integrator CBF, then closed the loop in MuJoCo with a trained locomotion policy. With the filter active the robot skirts the keep-out zone — the barrier h(t) stays non-negative and the base remains upright — whereas with it disabled the policy walks straight in.',
            video: {
              src: 'assets/videos/cbf_sim_sidebyside.mp4',
              poster: 'assets/images/cbf_sim_poster.png',
              caption:
                'MuJoCo: CBF off enters the keep-out zone, CBF on stops at the boundary',
            },
            image: {
              src: 'assets/images/cbf_phase2.png',
              alt: 'Closed-loop CBF in MuJoCo: top-down path skirting the keep-out, barrier h(t) staying non-negative, velocity command, and base height.',
              caption:
                'Top-down path (CBF on), barrier h(t) ≥ 0, and stability plots',
            },
          },
          {
            heading: 'On the Real Robot & Digital Twin',
            body: 'Ported the closed-form filter to a real-time C++ safety filter wired into the on-robot deployer (Unitree SDK2 + LibTorch on a Jetson Orin) and verified it against the Python reference. Running on the physical Go2, a live MuJoCo digital twin mirrors the robot from its onboard state, so the real run and its simulated counterpart can be played back side by side.',
            synced: {
              left: {
                label: 'Real Go2',
                src: 'assets/videos/cbf_real.mp4',
                poster: 'assets/images/cbf_real_poster.jpg',
              },
              right: {
                label: 'Simulation',
                src: 'assets/videos/cbf_sim_success.mp4',
                poster: 'assets/images/cbf_sim_success_poster.jpg',
              },
              caption: 'Press play — real and simulation run side by side.',
            },
          },
          {
            heading: 'Update: Adapted to LiDAR',
            body: 'The real-robot deployment above detected the keep-out zone using the Go2’s onboard camera. This was later replicated on the same safety-filter pipeline but with perception swapped from camera to the robot’s LiDAR — adapting the zone-detection front end to work off point-cloud data while keeping the same CBF filter logic downstream.',
            video: {
              src: 'assets/videos/cbf_lidar_real.mp4',
              poster: 'assets/images/cbf_lidar_real_poster.jpg',
              caption: 'CBF safety filter on the real Go2, driven by LiDAR-based keep-out zone detection.',
              aspect: 'aspect-[720/640]',
            },
          },
        ],
      },
    },
    {
      title: 'MPPI–CBF Integration for Safe Quadruped Navigation',
      dateRange: 'Oct. 2025 – Present',
      body: 'Integrated Model Predictive Path Integral (MPPI) control with Control Barrier Functions (CBF) to enable safe, autonomous point-to-point navigation on a Unitree Go2 quadruped. The sampling-based MPPI planner generates obstacle-avoiding trajectories while a CBF safety filter enforces formal keep-out guarantees around obstacles. Validated across cluttered, maze, and gauntlet courses in simulation — where plain MPPI entered keep-out zones, the CBF-filtered controller held positive clearance. This work is currently simulation-only; transferring the approach to hardware is ongoing. It led to a paper submitted to ACC 2027.',
      bodyLink: {
        text: 'a paper submitted to ACC 2027',
        href: '/publications/',
      },
      featured: true,
      repoUrl: 'https://github.com/alexkcoker/go2-mppi-cbf',
      media: {
        type: 'showcase',
        video: {
          src: 'assets/videos/cbfmppi_sidebyside.mp4',
          poster: 'assets/images/mppi_cbf_compare.png',
        },
        videoCaption: 'Side-by-side: plain MPPI vs MPPI-CBF (sim)',
        imagesCaption: 'MPPI-CBF results across obstacle courses',
        images: [
          {
            src: 'assets/images/mppi_cbf_single.png',
            alt: 'MPPI-CBF top-down path around a single obstacle with barrier h(t), speed command, and base-height plots.',
          },
          {
            src: 'assets/images/mppi_cbf_clutter.png',
            alt: 'MPPI-CBF navigating a cluttered field of obstacles from start to goal.',
          },
          {
            src: 'assets/images/mppi_cbf_maze.png',
            alt: 'MPPI-CBF path through a maze-like course with enforced keep-out margins.',
          },
          {
            src: 'assets/images/mppi_cbf_gauntlet.png',
            alt: 'MPPI-CBF traversing a gauntlet of staggered obstacles while maintaining clearance.',
          },
        ],
      },
    },
  ],
};

/**
 * /awards. Rendered as a compact timeline (AwardsTimeline), keeping any
 * slideshow media.
 */
export const awards: Section = {
  id: 'awards',
  heading: 'Awards & Accomplishments',
  cards: [
    {
      title: 'Southwest Robotics Symposium 2026 — 2nd Place Best Paper',
      dateRange: 'Nov. 2026',
      body: 'Exact-Safe MPPI (with Prof. Leilei Cui) took 2nd Place Best Paper at the 2026 Southwest Robotics Symposium, “Robotics in Extreme Environments,” hosted by Arizona State University. I presented the work in a talk and at a poster session.',
      bodyLink: { text: 'Exact-Safe MPPI', href: '/publications/' },
      wideMedia: true,
      media: {
        type: 'slideshow',
        images: [
          {
            src: 'assets/images/swrs_accepting_award.jpg',
            alt: 'Alex Coker on stage at the 2026 Southwest Robotics Symposium, accepting the 2nd Place Best Paper certificate.',
          },
          {
            src: 'assets/images/swrs_presenting.jpg',
            alt: 'Alex Coker presenting Exact-Safe MPPI on stage at the 2026 Southwest Robotics Symposium, in front of a slide on why classical control barrier functions force a soft-min.',
          },
          {
            src: 'assets/images/swrs_best_paper_certificate.jpg',
            alt: 'Southwest Robotics Symposium 2026 certificate awarding 2nd Place Best Paper to Alexander Coker and Leilei Cui for Exact-Safe MPPI.',
          },
        ],
      },
    },
    {
      title: 'UNM Pitch Contest — Arid Sustainability Award',
      body: 'Pitched a technology commercialization concept for sustainability in arid environments to a judging panel, and won the Arid Sustainability Award. The result turned as much on the delivery as on the idea: framing a technical concept for an audience that did not share my background, making the case for its feasibility and real-world impact in the time allowed, and defending it under questioning.',
      media: {
        type: 'image',
        src: 'assets/images/greengro.jpg',
        alt: 'UNM Pitch Contest — Arid Sustainability Award',
      },
    },
    {
      title: 'Lobo Hackathon — Second Place',
      body: 'Took second place presenting a technical, market-driven solution to judges under hackathon time pressure. Placing came down to communicating the engineering clearly and persuasively — explaining what we had built, why the approach worked, and who it was for, to an audience encountering the problem for the first time.',
      media: {
        type: 'image',
        src: 'assets/images/hack.jpg',
        alt: 'Lobo Hackathon — Second Place',
      },
    },
    {
      title: 'Sandia Thunderbird Intern Award',
      dateRange: 'Aug. 2026',
      body: 'Received Sandia National Laboratories’ Intern Thunderbird Award (Courageous) from the Student Intern Programs, recognizing initiative and excellence shown during the internship.',
      media: {
        type: 'slideshow',
        images: [
          {
            src: 'assets/images/sandia_thunderbird_group.jpg',
            alt: 'Alex Coker holding an Intern Thunderbird Award: Courageous certificate alongside fellow Sandia National Laboratories interns.',
          },
          {
            src: 'assets/images/sandia_thunderbird_cert_coins.jpg',
            alt: 'Close-up of the Intern Thunderbird Award: Courageous certificate, above both sides of the award challenge coin.',
          },
        ],
      },
    },
  ],
};

/** /outreach. */
export const outreach: Section = {
  id: 'outreach',
  heading: 'Outreach',
  cards: [
    {
      title: 'Youth Outreach in the Robotics Lab',
      // Not yet run — the "Planned" stamp and the future tense below keep it
      // from reading as something already happening.
      // TODO(alex): once the first visit happens, switch this to present
      // tense, give it a real date, and add a photo (see the `media` field
      // on the card below).
      dateRange: 'Planned',
      body: 'Planning a program to bring high-school-age students into the Learning and Control Lab. Each visit will pair a tour of the lab with a short lecture on what we work on and why it matters, live demonstrations of the robots, and hands-on activities where the students interact with the hardware themselves — the aim being to make robotics research feel concrete and reachable rather than abstract.',
    },
    {
      title: 'GearMasters Volunteering',
      body: 'Volunteered with GearMasters to support hands-on STEM education, mentoring students and assisting with engineering-focused activities.',
      media: {
        type: 'image',
        src: 'assets/images/gearmasters.webp',
        alt: 'GearMasters Volunteering',
      },
    },
  ],
};
