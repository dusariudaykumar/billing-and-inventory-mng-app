import Dashboard from '@/components/dashboard';
import Layout from 'components/layout';
import type { NextPageWithLayout } from '@/types/page-layout';
import Seo from 'components/seo';

const HomePage: NextPageWithLayout = () => {
  return (
    <>
      {/* <Seo templateTitle='Home' /> */}
      <Seo />
      <Dashboard />
    </>
  );
};

HomePage.getLayout = (page) => <Layout>{page}</Layout>;

export default HomePage;
