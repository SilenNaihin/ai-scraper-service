import { LinkedIn, X } from './svgImages';

export const FooterData = {
  logo: '/endflow/endflow_logo.svg',
  logoDark: '/endflow/endflow_logo_white.svg',
  footerText: 'Stop building lists. Start building pipeline.',
  copyright: `${new Date().getFullYear()} Endflow. All Rights Reserved`,
  email: 'contact@endflow.com',
  phone: '+3 230 705 5448',
  // explore: [
  //   {
  //     id: 1,
  //     name: 'About',
  //     link: '/about',
  //   },
  //   {
  //     id: 2,
  //     name: 'Build With Endflow',
  //     link: '/build',
  //   },
  //   {
  //     id: 3,
  //     name: 'Sequencer',
  //     link: '/sequencer',
  //   },
  //   {
  //     id: 4,
  //     name: 'Integrations',
  //     link: '/integrations',
  //   },
  // ],
  // resources: [
  //   {
  //     id: 1,
  //     name: 'Financial Advisors',
  //     link: '/financial',
  //   },
  //   {
  //     id: 2,
  //     name: 'Team',
  //     link: '/teams',
  //   },
  //   {
  //     id: 3,
  //     name: 'VARs',
  //     link: '/var',
  //   },
  //   {
  //     id: 4,
  //     name: 'Freight Brokers',
  //     link: '/freight',
  //   },
  //   {
  //     id: 5,
  //     name: 'Real Estate Agencies',
  //     link: '/real-estate',
  //   },
  //   {
  //     id: 6,
  //     name: 'Other',
  //     link: '/other',
  //   },
  // ],
  // resources: [],

  socialLinks: [
    {
      id: 1,
      name: <X />,
      link: 'https://x.com/endflowai',
    },
    // {
    //   id: 2,
    //   name: <Github />,
    //   link: '#',
    // },
    {
      id: 3,
      name: <LinkedIn />,
      link: 'https://www.linkedin.com/company/endflowai',
    },
  ],
};
