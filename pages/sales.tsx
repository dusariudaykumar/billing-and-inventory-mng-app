import SalesTable from '@/components/sales/sales-table';
import Layout from 'components/layout';
import type { NextPageWithLayout } from '@/types/page-layout';
import Seo from 'components/seo';

const Page: NextPageWithLayout = () => {
  return (
    <>
      {/* <Seo templateTitle='Home' /> */}
      <Seo />
      <SalesTable />
    </>
  );
};

Page.getLayout = (page) => <Layout>{page}</Layout>;

export default Page;
