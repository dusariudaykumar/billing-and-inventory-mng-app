import Svg, { G, Path } from 'react-native-svg';

const ink = '#101418';

/** The one-colour SRD mark, drawn in ink so it reads on the yellow disc. */
export function BrandMark({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox='0 0 100 100' accessible={false}>
      <G transform='translate(0 3)' fill={ink}>
        <Path
          fillRule='evenodd'
          d='M0 36.5A13 13 0 0 1 15.07 23.666A13 13 0 0 1 37.244 10.496A13 13 0 0 1 62.756 10.496A13 13 0 0 1 84.93 23.666A13 13 0 0 1 100 36.5C100 43 98 48 96 53Q92 48 85 48H77C64 48 71 32 54 32H46C29 32 36 48 23 48H15Q8 48 4 53C2 48 0 43 0 36.5Z M7.5 36.5a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0Z M21.5 18.5a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0Z M44.5 13a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0Z M67.5 18.5a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0Z M81.5 36.5a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0Z'
        />
        <G transform='translate(6 3) scale(.88 .93)'>
          <G transform='translate(0 12) scale(0.915)'>
            <Path
              fillRule='evenodd'
              d='M31 53Q28 46 20 46H13C-2 46 -3 67 8 72L18 76C21 77 21 83 17 83H7L0 94H17C34 94 35 71 23 66L13 62C10 61 10 57 14 57H28Z'
            />
          </G>
          <Path
            fillRule='evenodd'
            d='M34 98V51Q34 38 46 38H50C69 38 70 67 59 75L68 98H55L48 78H45.5V98ZM45.5 49V67H49C57 67 57 49 49 49Z'
          />
          <G transform='translate(8.5 12) scale(0.915)'>
            <Path
              fillRule='evenodd'
              d='M71 46H83Q100 46 100 65V75Q100 94 83 94H71ZM82 57V83H83Q89 83 89 74V66Q89 57 83 57Z'
            />
          </G>
        </G>
      </G>
    </Svg>
  );
}
