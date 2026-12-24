"use client";

import { useState } from "react";
import { DeliveryRoad, Scooter } from "@/components/art/delivery";
import { Genie, type GenieMood } from "@/components/art/genie";
import { Girl } from "@/components/art/girl";

interface Props {
  shop: string;
  says: string;
  mood: GenieMood;
  /** How far the scooter has gone along the 1280 unit road. */
  ride: number;
  /** Which part of the road a narrow screen shows: 0 is the start, 1 is the girl's door. */
  pan: number;
  bubbleLeft: number;
  driving?: boolean;
  delivered?: boolean;
  /** Height, and any text to show in the sky. */
  className: string;
  children?: React.ReactNode;
}

const GLIDE = "transition-transform duration-[1600ms] ease-in-out";

/** Genie on his scooter, somewhere between the restaurant and the girl's door. */
export function DeliveryStreet(props: Props) {
  const { shop, says, mood, ride, pan, bubbleLeft, driving, delivered, className, children } = props;
  const [gliding, setGliding] = useState(false);
  // Centred on a wide screen. On a narrow one the road slides along with the scooter.
  const slide = `translateX(calc(max(0px, (100cqw - 1280px) / 2) + min(0px, (100cqw - 1280px) * ${pan})))`;

  return (
    <div className={`@container relative overflow-hidden ${className}`}>
      <div className="absolute inset-x-0 bottom-0 h-[420px] bg-[linear-gradient(#ffac78_0,#ffe6c2_312px,#d8c9ae_312px,#d8c9ae_330px,#8f8674_330px,#8f8674_335px,#47554f_335px)]">
        <div className={`absolute top-0 left-0 h-full w-[1280px] ${GLIDE}`} style={{ transform: slide }}>
          <DeliveryRoad shop={shop} className="absolute inset-0 size-full" />
          <Girl talking={delivered} className="absolute top-[192px] left-[1153px] w-[84px]" />
          {/* The ledge in front of the girl */}
          <div className="absolute top-[282px] left-[1112px] h-[38px] w-[164px] border-t-[7px] border-[#c8361f] bg-[#fffaf0]" />

          <div
            className={`absolute bottom-6 left-0 h-[196px] w-40 ${GLIDE}`}
            style={{ transform: `translateX(${ride}px)` }}
            onTransitionStart={(event) => event.target === event.currentTarget && setGliding(true)}
            onTransitionEnd={(event) => event.target === event.currentTarget && setGliding(false)}
          >
            <Genie mood={mood} look={5} className="absolute bottom-[62px] left-[34px] w-24" />
            <Scooter
              rolling={gliding || Boolean(driving)}
              className="absolute bottom-0 left-0 h-[117px] w-40"
            />
            <p
              className="absolute bottom-[206px] w-[190px] rounded-2xl rounded-bl-sm border-[3px] border-ink bg-white px-3 py-1.5 leading-tight font-semibold"
              style={{ left: bubbleLeft }}
            >
              {says}
            </p>
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

/** The street when nothing is being delivered: Genie waits beside the order booth. */
export function QuietStreet({ says }: { says: string }) {
  return (
    <DeliveryStreet
      shop="Aaj ka khana"
      says={says}
      mood="normal"
      ride={8}
      pan={0}
      bubbleLeft={0}
      className="h-[345px]"
    />
  );
}
