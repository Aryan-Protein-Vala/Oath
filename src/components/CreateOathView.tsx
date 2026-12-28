"use client";

import { PhotoField } from "./SocialRansom";
import { useState, useEffect, useRef } from "react";
import { createOath, searchUsersByUsername, USERNAME_SEARCH_LIMIT, isMockMode } from "@/lib/data-hooks";
import {
  Zap,
  User,
  Users,
  DollarSign,
  Phone,
  Calendar,
  Shield,
  Repeat2, Dice5,
  CalendarClock,
  AlertCircle,
  Flame,
  Activity,
  Info,
  X,
  Target,
  ArrowRight,
  ArrowLeft,
  Check
} from "lucide-react";
import type { OathType, VerificationMethod } from "@/lib/types";
import { calculateHouseCut, stakeWithFee, formatCurrency, convertToUSD, convertToLocal, parseMoney } from "@/lib/utils";
import { useCurrencyInput, useRegion } from "@/lib/region-context";
import { useAuth } from "@/lib/auth-context";
import {choices,consequences} from "@/lib/consequences";
import {SquadSize} from "./ui/squad-size";
import { confirmAction } from "./ConfirmationModal";
import { showToast } from "./Toast";

function localDate(date:Date){
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}

export interface StakeProposal {
  id: string;
  goal: string;
  amount: string;
  currency: "INR" | "USD";
  deadline: string;
  expires_at: string;
  cadence: "once" | "daily";
  mode: "solo" | "duo" | "squad";
}

interface CreateOathViewProps {
  proposal?: StakeProposal;
  walletBalance: number;
  onOathCreated?: () => void;
  penaltyBoxUntil?: string | null;
}

export default function CreateOathView({ proposal, walletBalance, onOathCreated, penaltyBoxUntil }: CreateOathViewProps) {
  const { user } = useAuth();
  const { region, formatCurrency: formatRegionCurrency } = useRegion();
  const isPenaltyBoxActive = Boolean(
    penaltyBoxUntil && new Date(penaltyBoxUntil).getTime() > Date.now()
  );

  // Step wizard state (1: The Oath & Mode, 2: Schedule & Verification, 3: Stakes & Consequences)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const scrollPanel=useRef<HTMLDivElement>(null);
  useEffect(()=>{scrollPanel.current?.scrollTo({top:0});},[currentStep]);

  // Form state
  const [oathStatement, setOathStatement] = useState(proposal?.goal ?? "");
  const [oathType, setOathType] = useState<OathType>(proposal?.mode ?? "solo");
  const [consequenceType, setConsequenceType] = useState<keyof typeof consequences>("fiat");
  const [verificationMethod, setVerificationMethod] = useState<VerificationMethod>(proposal?.mode === "duo" ? "peer" : proposal?.mode === "squad" ? "quorum" : "nominee");
  const [groupMode, setGroupMode] = useState<"weakest_link" | "survival">("survival");
  const [maxPlayers, setMaxPlayers] = useState<number>(4);
  const [stakeAmount, setStakeAmount] = useCurrencyInput(proposal ? {raw: proposal.amount, region: proposal.currency === "INR" ? "in" : "global"} : undefined);
  const due = proposal ? new Date(proposal.deadline) : null;
  const [deadline, setDeadline] = useState(due ? localDate(due) : "");
  const originalTime = due?.toTimeString().slice(0,8) ?? "23:59:59";
  const [time,setTime] = useState(originalTime);
  const [cadence, setCadence] = useState<"daily" | "once">(proposal?.cadence ?? "daily");
  const scheduled = () => {
    if (!deadline) return new Date(NaN);
    if (due && cadence === "once") {
      if (deadline === localDate(due) && time === originalTime) return due;
      return new Date(deadline + "T" + time);
    }
    return new Date(deadline + "T23:59:59.999");
  };
  const [dare, setDare] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [processing, setProcessing] = useState(false);
  const [socialPhone, setSocialPhone] = useState("");
  const [socialMessage, setSocialMessage] = useState("");
  const [nomineeEmail, setNomineeEmail] = useState("");
  const [showNomineeSuggestions, setShowNomineeSuggestions] = useState(false);
  const [antiCharityCause, setAntiCharityCause] = useState("Opposing Political Party");
  const [opponentUsername, setOpponentUsername] = useState("");
  const [showOpponentSuggestions, setShowOpponentSuggestions] = useState(false);
  const [opponentId, setOpponentId] = useState("");
  const [squadMembers, setSquadMembers] = useState<{ id: string; username: string; display_name?: string }[]>([]);
  const [infoModal, setInfoModal] = useState<{ title: string; desc: string } | null>(null);

  const isFinancial = consequenceType === "fiat";

  const stakeNum = parseMoney(stakeAmount);
  const stakeUsd = convertToUSD(stakeNum, region);
  const multiplier = 1;
  const totalStakeUsd = isFinancial ? stakeUsd * multiplier : 0;
  const protocolFeeUsd = isFinancial ? calculateHouseCut(totalStakeUsd) : 0;
  const totalChargedUsd = stakeWithFee(totalStakeUsd);
  const isOverBudget = isFinancial && totalChargedUsd > walletBalance;

  const [submitting, setSubmitting] = useState(false);
  const nomineeSuggestions = useUsernameMatches(
    showNomineeSuggestions && verificationMethod === "nominee" ? nomineeEmail : ""
  ).filter(u => u.id !== user?.id && u.username.toLowerCase() !== user?.user_metadata?.username?.toLowerCase());
  const opponentSuggestions = useUsernameMatches(
    showOpponentSuggestions && oathType !== "solo" ? opponentUsername : ""
  ).filter(u => u.id !== user?.id && (oathType !== "squad" || !squadMembers.some(m => m.id === u.id)));

  const handleAddSquadMember = (u: { id?: string; username: string; display_name?: string }) => {
    if (u.id === user?.id) {
      showToast("You cannot invite yourself", "error");
      return;
    }
    if (squadMembers.length >= maxPlayers - 1) {
      showToast(`Squad full (max ${maxPlayers} including you)`, "error");
    } else if (squadMembers.find((m) => m.id === u.id || m.username.toLowerCase() === u.username.toLowerCase())) {
      showToast("User already added", "error");
    } else {
      setSquadMembers(prev => prev.length>=maxPlayers-1||prev.some(m=>m.id===u.id)?prev:[...prev,{id:u.id||"",username:u.username,display_name:u.display_name}]);
      setOpponentUsername("");
      setShowOpponentSuggestions(false);
    }
  };

  const handleAddFromInput = async () => {
    if (!opponentUsername.trim()) return;
    const clean = opponentUsername.replace(/^@+/, "").trim();
    if (clean.toLowerCase() === user?.user_metadata?.username?.toLowerCase()) {
      showToast("You cannot invite yourself", "error");
      return;
    }
    const results = await searchUsersByUsername(clean);
    const match = results.find((u) => u.username.toLowerCase() === clean.toLowerCase());
    if (match) {
      handleAddSquadMember(match);
    } else {
      showToast(`User @${clean} not found`, "error");
    }
  };

  const handleSubmit = async () => {
    if (isPenaltyBoxActive) {
      showToast(`Account locked in The Penalty Box until ${new Date(penaltyBoxUntil!).toLocaleDateString()} for 3 consecutive failures. No oath creation allowed.`, "error");
      return;
    }

    if (!oathStatement.trim()) {
      showToast("Add a goal. The void won’t sign back.", "error");
      return;
    }

    if(consequenceType==="anti_charity"&&!antiCharityCause.trim()){showToast("Choose a cause first.", "error");return;}
    if (isFinancial) {
      if (stakeUsd <= 0) {
        showToast("No stake, no oath. Put something on the line.", "error");
        return;
      }
      if (isOverBudget) {
        showToast(`Insufficient funds. You need ${formatRegionCurrency(totalChargedUsd)} (${formatRegionCurrency(totalStakeUsd)} stake + 10% platform fee) for this ${oathType} oath.`, "error");
        return;
      }
    }
    if (!deadline) {
      showToast("Set a deadline. An oath without a deadline is a wish.", "error");
      return;
    }

    const deadlineDate = scheduled();
    if (!Number.isFinite(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      showToast("Deadline must be in the future.", "error");
      return;
    }
    if (verificationMethod === "nominee" && !nomineeEmail.trim()) {
      showToast("Please provide the nominee @username or referee email.", "error");
      return;
    }
    if (consequenceType === "dare" && !dare.trim()) {
      showToast("Write the dare first.", "error");
      return;
    }
    if (consequenceType === "social_ransom") {
      if (processing) { showToast("Wait for your photo to finish.", "error"); return; }
      const cleanPhone = socialPhone.replace(/\D/g, "");
      if (cleanPhone.length < 10) {
        showToast("Please enter a valid phone number with country/area code.", "error");
        return;
      }
      if (!socialMessage.trim() || socialMessage.trim().length < 5) {
        showToast("Social ransom requires a message of at least 5 characters.", "error");
        return;
      }
    }

    const statementWithCause = oathStatement.trim();

    setSubmitting(true);
    let finalOpponentId = opponentId;
    if (oathType === "duo") {
      if (!finalOpponentId && opponentUsername.trim()) {
        const clean = opponentUsername.replace(/^@+/, "").trim();
        const results = await searchUsersByUsername(clean);
        const match = results.find(u => u.username.toLowerCase() === clean.toLowerCase());
        if (match?.id) {
          finalOpponentId = match.id;
        }
      }
      if (!finalOpponentId) {
        showToast("Please select a registered opponent for your Duo challenge.", "error");
        setSubmitting(false);
        return;
      }
      if (finalOpponentId === user?.id) {
        showToast("That’s you. Try Solo for a civil war.", "error");
        setSubmitting(false);
        return;
      }
    }

    if (verificationMethod === "nominee") {
      const cleanNominee = nomineeEmail.replace(/^@+/, "").trim().toLowerCase();
      if (
        cleanNominee === user?.user_metadata?.username?.toLowerCase() ||
        (user?.email && nomineeEmail.trim().toLowerCase() === user.email.toLowerCase())
      ) {
        showToast("You cannot select yourself as nominee referee.", "error");
        setSubmitting(false);
        return;
      }
    }

    if(oathType==="squad" && squadMembers.length!==maxPlayers-1){
      showToast("Match the squad size to your invitations.", "error");
      setSubmitting(false);
      return;
    }

    if (proposal) {
      const accepted = await confirmAction({
        title: "Lock this stake?",
        message: <span className="block break-words">
          <span className="block max-h-24 overflow-auto">{statementWithCause}</span>
          {oathType} · {cadence} · {deadlineDate.toLocaleString()} ({Intl.DateTimeFormat().resolvedOptions().timeZone})
          <br/>Review by {verificationMethod === "nominee" ? nomineeEmail : verificationMethod === "peer" ? opponentUsername : "squad quorum"}.
          <br/>{formatRegionCurrency(totalStakeUsd)} at risk + {formatRegionCurrency(protocolFeeUsd)} non-refundable fee.
          <br/>Wallet debit {formatRegionCurrency(totalChargedUsd)} ({formatCurrency(totalChargedUsd,"global")} USD).
        </span>,
        confirmLabel: "Pay " + formatRegionCurrency(totalChargedUsd) + " and create",
        cancelLabel: "Keep editing",
      });
      if (!accepted) { setSubmitting(false); return; }
    }
    const { error } = await createOath({
      stakeLinkId: proposal?.id,
      oath_statement: statementWithCause,
      deadline: deadlineDate.toISOString(),
      oath_type: oathType,
      verification_method: verificationMethod,
      consequence_type: consequenceType,
      stake_amount: isFinancial ? stakeUsd : 0,
      nominee_email: verificationMethod==="nominee"?nomineeEmail:undefined,
      dare_text: consequenceType==="dare" ? dare.trim() : undefined,
      social_ransom_photo: consequenceType==="social_ransom" ? photo : undefined,
      social_ransom_phone: consequenceType==="social_ransom"?socialPhone:undefined,
      social_ransom_message: consequenceType==="social_ransom"?socialMessage:undefined,
      anti_charity_cause: consequenceType === "anti_charity" ? antiCharityCause : undefined,
      min_players: oathType === "squad" ? maxPlayers : (oathType === "duo" ? 2 : 1),
      max_players: oathType === "squad" ? maxPlayers : (oathType === "duo" ? 2 : 1),
      group_mode: oathType === "duo" || oathType === "squad" ? groupMode : undefined,
      opponent_id: oathType === "duo" && finalOpponentId ? finalOpponentId : undefined,
      opponent_ids: oathType === "squad" && squadMembers.length > 0 ? squadMembers.map(m => m.id) : undefined,
      cadence,
    });
    setSubmitting(false);
    if (error) {
      showToast(error, "error");
    } else {
      showToast(isFinancial?"Stake locked. Your wallet is rooting for you.":"Oath created. No charge. Sleep lightly.", "success");
      onOathCreated?.();
    }
  };

  return (
    <div ref={scrollPanel} className="composer flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-2 sm:px-6 relative">
      <div className="w-full max-w-2xl mx-auto pb-16 sm:pb-32">
        <header className="compose-head">
          <h1>Create an <em>oath</em></h1>
          <p>{["Give your future self a problem.","When’s the funeral for your excuses?","Which part of you is sweating?"][currentStep-1]}</p>
          <ol aria-label="Oath progress">{["Goal","Verification","Stakes"].map((name,i)=>
            <li key={name} aria-current={currentStep===i+1?"step":undefined} data-reached={i<currentStep}>{i+1}. {name}</li>)}</ol>
        </header>
        {proposal && (
          <aside className="mb-5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 p-4 text-sm leading-relaxed">
            <strong>Assistant draft · {proposal.currency} {proposal.amount} per person before fees</strong>
            <p>Nothing locked yet. Review on OATH by {new Date(proposal.expires_at).toLocaleString()}. A human checks your proof.</p>
            <p>Proposed deadline · {new Date(proposal.deadline).toLocaleString()} ({Intl.DateTimeFormat().resolvedOptions().timeZone})</p>
          </aside>
        )}
        {/* ---- STEP 1: THE OATH & MODE ---- */}
        {currentStep === 1 && (
          <div className="space-y-6 fade-in">
            {/* THE OATH STATEMENT */}
            <div className="p-5 bg-white dark:bg-zinc-950/50">
              <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-3 block">
                I swear to
              </label>
              <textarea
                value={oathStatement}
                onChange={(e) => setOathStatement(e.target.value)}
                placeholder="run 5 km before my bed files a missing person report…"
                className="w-full text-xl font-extrabold text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 bg-transparent p-0 resize-none focus:ring-0 leading-relaxed"
                rows={3}
                aria-label="I swear to"

              />
            </div>

            {/* PROOF CADENCE SELECTOR */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <label className="text-xs text-zinc-500 font-bold block">
                  Proof frequency
                </label>
                <span className="text-xs text-amber-600 dark:text-amber-400 font-bold">
                  {cadence === "daily" ? "Daily upload required" : "Single upload at deadline"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <TypeButton
                  icon={<Flame className="w-4 h-4 text-amber-500" />}
                  label="Daily Proof"
                  sublabel="Upload every 24h"
                  isActive={cadence === "daily"}
                  onClick={() => setCadence("daily")}
                  onInfo={() => setInfoModal({
                    title: "Daily Proof frequency",
                    desc: "You must submit verified proof every single day before 12:00 AM midnight in your local timezone. In multiplayer challenges (Duo/Squad/Lobby), each member follows their own country's 12:00 AM midnight. If you miss even one day's upload, the oath immediately fails, your stake is seized, and your loss streak increases.",
                  })}
                />
                <TypeButton
                  icon={<Target className="w-4 h-4 text-blue-500" />}
                  label="One-Time Deadline"
                  sublabel="Submit once by deadline"
                  isActive={cadence === "once"}
                  onClick={() => setCadence("once")}
                  onInfo={() => setInfoModal({
                    title: "One-Time Proof Deadline",
                    desc: "You have until the final deadline to submit your proof. You only need to verify your achievement once on or before the timer expires.",
                  })}
                />
              </div>
            </div>

            {/* OATH TYPE */}
            <div>
              <label className="text-xs text-zinc-500 mb-3 block">
                Oath type
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <TypeButton
                  icon={<User className="w-4 h-4" />}
                  label="Solo"
                  sublabel="Me vs. me"
                  isActive={oathType === "solo"}
                  onClick={() => {
                    setOathType("solo");
                    setVerificationMethod("nominee");
                    if (oathType !== "solo") {
                      setOpponentUsername("");
                      setOpponentId("");
                      setShowOpponentSuggestions(false);
                      if(!choices["solo"].includes(consequenceType)) setConsequenceType("fiat");
                    }
                  }}
                />
                <TypeButton
                  icon={<Users className="w-4 h-4" />}
                  label="Duo"
                  sublabel="Friendly fire"
                  isActive={oathType === "duo"}
                  onClick={() => {
                    setOathType("duo");
                    setVerificationMethod("peer");
                    if (oathType !== "duo") {
                      setOpponentUsername("");
                      setOpponentId("");
                      setShowOpponentSuggestions(false);
                      if(!choices["duo"].includes(consequenceType)) setConsequenceType("fiat");
                    }
                  }}
                />
                <TypeButton
                  icon={<Users className="w-4 h-4" />}
                  label="Squad"
                  sublabel="3–100 players"
                  isActive={oathType === "squad"}
                  onClick={() => {
                    setOathType("squad");
                    setVerificationMethod("quorum");
                    if (oathType !== "squad") {
                      setOpponentUsername("");
                      setOpponentId("");
                      setShowOpponentSuggestions(false);
                      if(!choices["squad"].includes(consequenceType)) setConsequenceType("fiat");
                    }
                  }}
                />
              </div>
            </div>

            {oathType === "squad" && <SquadSize size={maxPlayers} invited={squadMembers.length} onChange={setMaxPlayers} />}

            {/* DUO / SQUAD GROUP MODE */}
            {(oathType === "duo" || oathType === "squad") && (
              <div>
                <label className="text-xs text-zinc-500 mb-3 block">
                  Group Mode
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <TypeButton
                    icon={<Zap className="w-4 h-4" />}
                    label="Weakest Link"
                    sublabel="One falls, all fall"
                    isActive={groupMode === "weakest_link"}
                    onClick={() => setGroupMode("weakest_link")}
                    onInfo={() => setInfoModal({ title: "Weakest Link", desc: "One failure ends the challenge. Only the member who failed owes the consequence. Other open stakes are refunded." })}
                  />
                  <TypeButton
                    icon={<Activity className="w-4 h-4" />}
                    label="Survival"
                    sublabel="Individual stakes"
                    isActive={groupMode === "survival"}
                    onClick={() => setGroupMode("survival")}
                    onInfo={() => setInfoModal({ title: "Survival Mode", desc: "Each player finishes independently. A teammate’s failure won’t end your run." })}
                  />
                </div>
              </div>
            )}

            {/* DUO OPPONENT OR SQUAD INVITES */}
            {(oathType === "duo" || oathType === "squad") && (
              <div className="p-4 bg-zinc-50 dark:bg-zinc-950/50 fade-in">
                <div className="flex items-center gap-2 mb-3">
                  <Users className="w-3.5 h-3.5 text-zinc-500" />
                  <span className="text-xs font-bold text-zinc-600 dark:text-zinc-500">
                    {oathType === "squad" ? `Invite players · ${squadMembers.length+1}/${maxPlayers} including you` : "Opponent @username"}
                  </span>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0" onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) setShowOpponentSuggestions(false)}}>
                    <input
                      type="text"
                      value={opponentUsername}
                      onChange={(e) => {
                        setOpponentId("");
                        setOpponentUsername(e.target.value);
                        setShowOpponentSuggestions(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && oathType === "squad") {
                          e.preventDefault();
                          handleAddFromInput();
                        }
                      }}
                      onFocus={event => {
                        setShowOpponentSuggestions(true);
                        event.currentTarget.scrollIntoView({ block: "center", behavior: "instant" });
                      }}
                      placeholder={oathType === "squad" ? "Search @username to invite" : "@username"}
                      className="w-full px-3.5 py-3 text-base sm:text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none transition-colors"
                    />

                    {showOpponentSuggestions && opponentSuggestions.length > 0 && (
                      <div
                        onMouseDown={(e) => e.preventDefault()}
                        className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-[#0a0a0f] z-30 max-h-40 overflow-y-auto"
                      >
                        {opponentSuggestions.map((u) => (
                          <button
                            key={u.username}
                            type="button"
                            className="w-full text-left px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-between"
                            onClick={() => {
                              if (oathType === "squad") {
                                handleAddSquadMember(u);
                              } else {
                                setOpponentUsername("@" + u.username);
                                setOpponentId(u.id || "");
                                setShowOpponentSuggestions(false);
                              }
                            }}
                          >
                            <span className="font-bold text-zinc-950 dark:text-zinc-100 text-sm">@{u.username}</span>
                            <span className="text-xs text-zinc-500 truncate ml-2">{u.display_name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {oathType === "squad" && (
                    <button
                      type="button"
                      onClick={handleAddFromInput}
                      className="px-4 py-3 bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-extrabold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors shrink-0"
                    >
                      Add
                    </button>
                  )}
                </div>

                {oathType === "squad" && squadMembers.length > 0 && (
                  <div className="mt-4 space-y-2">
                    {squadMembers.map((member) => (
                      <div key={member.id} className="flex items-center justify-between p-2 bg-white dark:bg-zinc-900">
                        <div className="flex flex-col">
                          <span className="text-sm font-bold">@{member.username}</span>
                        </div>
                        <button
                          onClick={() => setSquadMembers(squadMembers.filter(m => m.id !== member.id))}
                          className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded text-red-500 transition-colors shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* STEP 1 NEXT BUTTON (Natural scroll flow, 100% responsive within borders) */}
            <div className="pt-6 mt-6 flex items-center justify-end w-full">
              <button
                type="button"
                onClick={() => {
                  if (!oathStatement.trim()) {
                    showToast("Add a goal. The void won’t sign back.", "error");
                    return;
                  }
                  if (oathType === "duo") {
                    if (!opponentUsername.trim() && !opponentId) {
                      showToast("Please enter an opponent @username for this duel.", "error");
                      return;
                    }
                    const clean = opponentUsername.replace(/^@+/, "").trim().toLowerCase();
                    if (clean === user?.user_metadata?.username?.toLowerCase() || opponentId === user?.id) {
                      showToast("That’s you. Try Solo for a civil war.", "error");
                      return;
                    }
                  }
                  if (oathType === "squad" && (squadMembers.length !== maxPlayers-1 || opponentUsername.trim())) {
                    showToast(opponentUsername.trim()?"Add or clear the username first.":`Invite ${maxPlayers-1-squadMembers.length} more or edit squad size.`, "error");
                    return;
                  }
                  setCurrentStep(2);
                }}
                disabled={!oathStatement.trim() || (oathType === "duo" && !opponentUsername.trim() && !opponentId)}
                className="w-full sm:w-auto px-6 py-3.5 bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 font-extrabold text-xs flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <span>Next: Schedule & Verification</span> <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {/* ---- STEP 2: SCHEDULE & VERIFICATION ---- */}
        {currentStep === 2 && (
          <div className="space-y-6 fade-in">
            {/* DEADLINE */}
            <div className="p-4 bg-white dark:bg-zinc-950/50">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 block">
                  {cadence === "daily" ? "Duration" : "Deadline"}
                </label>
                <span className="text-xs text-zinc-500 font-bold">
                  {cadence === "daily" ? "Proof by midnight, local time" : "Single proof by date"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-zinc-500" />
                <input
                  aria-label="Deadline" type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  min={localDate(new Date())}
                  className="w-full text-base sm:text-lg bg-transparent p-0 text-zinc-900 dark:text-zinc-200 font-bold focus:outline-none"

                />
              </div>
              {proposal && cadence === "once" && (
                <label className="block mt-3 text-sm">Local time · {Intl.DateTimeFormat().resolvedOptions().timeZone}
                  <input aria-label="Deadline time" className="block w-full mt-2 text-base font-bold" type="time" step="1" value={time} onChange={e=>setTime(e.target.value)} />
                </label>
              )}
              {/* Quick deadline buttons */}
              <div className="flex flex-wrap items-center gap-2 mt-4">
                {[
                  { label: "7d", days: 7 },
                  { label: "14d", days: 14 },
                  { label: "30d", days: 30 },
                  { label: "90d", days: 90 },
                ].map(({ label, days }) => {
                  const d = new Date();
                  d.setDate(d.getDate() + days);
                  const val = localDate(d);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setDeadline(val)}
                      className={`px-3 sm:px-2.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-bold transition-colors ${
                        deadline === val
                        ? " bg-zinc-950 text-white dark:text-zinc-200 dark:bg-zinc-800"
                        : " text-zinc-700 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200"
                      }`}
                    >
                      +{label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* VERIFICATION METHOD */}
            <div>
              <label className="text-xs text-zinc-500 mb-3 block">
                Verification Method
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <TypeButton
                  icon={<Shield className="w-4 h-4" />}
                  label="Nominee"
                  sublabel="Pick a witness"
                  isActive={verificationMethod === "nominee"}
                  onClick={() => setVerificationMethod("nominee")}
                  disabled={oathType !== "solo"}
                />
                <TypeButton
                  icon={<Users className="w-4 h-4" />}
                  label="Peer"
                  sublabel="Opponent verifies"
                  isActive={verificationMethod === "peer"}
                  onClick={() => setVerificationMethod("peer")}
                  disabled={oathType !== "duo"}
                />
                <TypeButton
                  icon={<Users className="w-4 h-4" />}
                  label="Quorum"
                  sublabel=">50% vote"
                  isActive={verificationMethod === "quorum"}
                  onClick={() => setVerificationMethod("quorum")}
                  disabled={oathType !== "squad"}
                />
              </div>
            </div>

            {/* NOMINEE INPUT (IF SOLO) */}
            {verificationMethod === "nominee" && (
              <div className="p-4 bg-zinc-50 dark:bg-zinc-950/50 fade-in">
                <div className="flex items-center gap-2 mb-3">
                  <Shield className="w-3.5 h-3.5 text-zinc-500" />
                  <span className="text-xs font-bold text-zinc-600 dark:text-zinc-500">
                    Nominee @username
                  </span>
                  <button
                    type="button"
                    onClick={() => setInfoModal({
                      title: "Trustworthy Nominees",
                      desc: "Your nominee decides if your proof counts. Pick someone immune to puppy eyes."
                    })}
                    className="ml-auto text-zinc-400 hover:text-zinc-950 dark:hover:text-white"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="relative" onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) setShowNomineeSuggestions(false)}}>
                  <input
                    type="text"
                    value={nomineeEmail}
                    onChange={(e) => {
                      setNomineeEmail(e.target.value);
                      setShowNomineeSuggestions(true);
                    }}
                    onFocus={event => {
                      setShowNomineeSuggestions(true);
                      event.currentTarget.scrollIntoView({ block: "center", behavior: "instant" });
                    }}

                    placeholder="@username"
                    className="w-full px-3.5 py-3 text-base sm:text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none transition-colors"
                  />
                  {showNomineeSuggestions && nomineeSuggestions.length > 0 && (
                    <div
                      onMouseDown={(e) => e.preventDefault()}
                      className="nominee-results mt-2 bg-white dark:bg-[#0a0a0f] z-30 max-h-40 overflow-y-auto"
                    >
                      {nomineeSuggestions.map((u) => (
                        <button
                          key={u.username}
                          type="button"
                          className="w-full text-left px-3 min-h-11 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-900 flex items-center justify-between"
                          onClick={() => {
                            setNomineeEmail("@" + u.username);
                            setShowNomineeSuggestions(false);
                          }}
                        >
                          <span className="font-bold text-zinc-950 dark:text-zinc-100 text-sm">@{u.username}</span>
                          <span className="text-xs text-zinc-500 truncate ml-2">{u.display_name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                  <div className="mt-2 p-2 bg-yellow-100/50 dark:bg-yellow-950/30 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-yellow-600 dark:text-yellow-500 mt-0.5 shrink-0" />
                    <p className="text-xs text-yellow-800 dark:text-yellow-200/80 leading-tight">
                      <strong className="font-bold">IMPORTANT:</strong> Type `@` followed by the username of a trustworthy referee. <span className="underline decoration-yellow-400/50">The nominee must already have an account on this app</span>, otherwise they cannot verify your proof.
                    </p>
                  </div>

                <p className="text-xs font-bold text-zinc-500 mt-2.5">
                  We’ll notify your referee. Pick someone immune to puppy eyes.
                </p>
              </div>
            )}

            {/* STEP 2 NAVIGATION BUTTONS (Natural scroll flow, 100% responsive within borders) */}
            <div className="pt-6 mt-6 flex items-center justify-between gap-2 sm:gap-3 w-full">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="px-4 sm:px-5 py-3.5 bg-white dark:bg-zinc-900 text-xs font-extrabold hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" /> Back
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!deadline) {
                    showToast("Set a deadline. An oath without a deadline is a wish.", "error");
                    return;
                  }
                  const deadlineDate = scheduled();
                  if (!Number.isFinite(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
                    showToast("Deadline must be in the future.", "error");
                    return;
                  }
                  if (verificationMethod === "nominee" && !nomineeEmail.trim()) {
                    showToast("Please provide the nominee @username or referee email.", "error");
                    return;
                  }
                  setCurrentStep(3);
                }}
                disabled={!deadline || (verificationMethod === "nominee" && !nomineeEmail.trim())}
                className="flex-1 sm:flex-initial px-4 sm:px-6 py-3.5 bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 font-extrabold text-xs flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-w-0"
              >
                <span className="truncate sm:hidden">Next: Stakes</span>
                <span className="hidden sm:inline">Next: Stakes & Consequences</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {/* ---- STEP 3: STAKES & CONSEQUENCES ---- */}
        {currentStep === 3 && (
          <div className="space-y-6 fade-in">
            {/* CONSEQUENCE TYPE */}
            <div>
              <label className="text-xs text-zinc-500 mb-3 block">
                Consequence Type
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                {choices[oathType].filter(key=>!proposal || key==="fiat").map(key=>{
                  const [label,sublabel,desc]=consequences[key]
                  const Icon={dare:Dice5,fiat:DollarSign,social_ransom:Phone,anti_charity:Flame,public_shame:AlertCircle,rematch:Repeat2,squad_duty:CalendarClock}[key]
                  return <TypeButton key={key} icon={<Icon/>} label={label} sublabel={sublabel}
                    isActive={consequenceType===key} onClick={()=>setConsequenceType(key)}
                    onInfo={()=>setInfoModal({title:label,desc})}/>
                })}
              </div>
              <p className="text-muted text-sm mt-3">{consequences[consequenceType][2]}</p>
            </div>

            {consequenceType === "dare" && (
              <label className="block space-y-2 text-sm font-bold">
                <span>If I miss, I’ll…</span>
                <textarea className="block w-full p-4 bg-white dark:bg-zinc-900" maxLength={200}
                  value={dare} onChange={e=>setDare(e.target.value)} rows={3}
                  placeholder="Change my username to @lost_to_a_treadmill for 24 hours." />
                <span className="block text-xs text-muted">Keep it safe and voluntary. No automatic posts or profile changes. {dare.length}/200</span>
              </label>
            )}
            {(consequenceType === "social_ransom") && (
              <div className="p-4 bg-white dark:bg-zinc-950/50 space-y-4 fade-in">
                <div className="flex items-center gap-2 mb-2">
                  <Phone className="w-4 h-4 text-zinc-950 dark:text-zinc-500" />
                  <span className="text-xs font-bold text-zinc-950 dark:text-zinc-400">
                    Social Ransom Target
                  </span>
                </div>
                <input
                  type="tel"
                  value={socialPhone}
                  onChange={(e) => setSocialPhone(e.target.value)}
                  placeholder="Friend's phone number"
                  className="w-full px-3 py-3 text-sm bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none"
                />
                <textarea
                  value={socialMessage}
                  onChange={(e) => setSocialMessage(e.target.value)}
                  placeholder="The message you’ll send if you miss it…"
                  className="w-full px-3 py-3 text-sm resize-none bg-white dark:bg-zinc-950 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none"
                  rows={3}
                />
                <PhotoField photo={photo} onPhoto={setPhoto} busy={processing} onBusy={setProcessing} />
              </div>
            )}

            {/* ANTI-CHARITY FIELDS */}
            {consequenceType === "anti_charity" && (
              <div className="p-4 bg-white dark:bg-zinc-950/50 space-y-3 fade-in">
                <div className="flex items-center gap-2 mb-1">
                  <Flame className="w-4 h-4 text-red-600" />
                  <span className="text-xs font-bold text-zinc-950 dark:text-zinc-400">
                    Despised Cause
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    "Opposing Political Party",
                    "Scientology Foundation",
                    "Anti-Renewable Coal PAC",
                    "Tobacco Research Institute"
                  ].map((cause) => (
                    <button
                      key={cause}
                      type="button"
                      onClick={() => setAntiCharityCause(cause)}
                      className={`p-2.5 text-left text-xs font-bold transition-colors ${
                        antiCharityCause === cause
                        ? " bg-red-600 text-white"
                        : " "
                      }`}
                    >
                      {cause}
                    </button>
                  ))}
                </div>
                <div className="pt-2">
                  <input
                    type="text"
                    placeholder="Or enter custom despised cause / organization..."
                    value={["Opposing Political Party", "Scientology Foundation", "Anti-Renewable Coal PAC", "Tobacco Research Institute"].includes(antiCharityCause) ? "" : antiCharityCause}
                    onChange={(e) => setAntiCharityCause(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-zinc-50 dark:bg-zinc-900 text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:outline-none transition-colors"
                  />
                </div>
              </div>
            )}

            {/* STAKE AMOUNT */}
            {isFinancial && (
              <div className="p-4 bg-white dark:bg-zinc-950/50">
                <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-2 block">
                  Or I lose
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-extrabold text-zinc-500">{region === "in" ? "₹" : "$"}</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01" value={stakeAmount}
                    onChange={(e) => setStakeAmount(e.target.value)}
                    placeholder="0"
                    min="0.01"
                    className="w-full text-3xl font-extrabold text-zinc-950 dark:text-zinc-100 bg-transparent p-0 stake-number focus:outline-none"

                  />
                </div>
                {stakeAmount && stakeUsd <= 0 && <p role="alert" className="text-xs mt-2">Enter a positive amount with up to two decimals worth at least one US cent.</p>}
                {stakeUsd > 0 && convertToLocal(stakeUsd, region) !== stakeNum && <p className="text-xs mt-2">Stake adjusted to {formatCurrency(stakeUsd, region)} because balances settle in USD cents.</p>}
                <div className="flex items-center justify-between mt-2">
                  <span
                    className={`text-xs font-bold ${
                      isOverBudget ? "text-red-500" : "text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    Wallet Balance: {formatRegionCurrency(walletBalance)}
                  </span>
                  <span className="text-xs font-bold text-zinc-500">
                    Upfront fee: 10%
                  </span>
                </div>
                {stakeNum > 0 && (
                  <div className="mt-3 p-2.5 bg-zinc-100 dark:bg-zinc-900 text-xs space-y-1">
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                      <span>Base Escrow Stake {multiplier > 1 ? `(${multiplier}x pot)` : ""}:</span>
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">{formatRegionCurrency(totalStakeUsd)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                      <span>Platform Fee (+10% upfront):</span>
                      <span className="font-bold text-amber-600 dark:text-amber-400">+{formatRegionCurrency(protocolFeeUsd)}</span>
                    </div>
                    <div className="pt-1 flex justify-between font-bold text-zinc-950 dark:text-zinc-50">
                      <span>Total Charged from Wallet:</span>
                      <span className={isOverBudget ? "text-red-500" : "text-emerald-600 dark:text-emerald-400"}>
                        {formatRegionCurrency(totalChargedUsd)}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 pt-0.5 leading-normal flex items-start gap-1">
                      <Check className="w-3 h-3 text-zinc-500 shrink-0 mt-0.5" />
                      <span>Non-refundable 10% platform fee is retained by Oath. Winners receive 100% of their escrow pot ({formatRegionCurrency(totalStakeUsd)}). If you fail, your stake is lost and the 10% fee stays with Oath.</span>
                    </div>
                  </div>
                )}
                {/* Quick stake buttons */}
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {(region === "in" ? [500, 1000, 2500, 5000, 10000] : [25, 50, 100, 250, 500]).map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setStakeAmount(amount.toString())}
                      className={`px-3 sm:px-2.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-bold transition-colors ${
                        stakeNum === amount
                        ? " bg-zinc-950 text-white dark:text-zinc-200 dark:bg-zinc-800"
                        : " text-zinc-700 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200"
                      }`}
                    >
                      {region === "in" ? `₹${amount}` : `$${amount}`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* SUMMARY & SUBMIT */}
            <div className="pt-5">
              {/* Preview sentence */}
              {oathStatement && (
                <div className="mb-4 p-4 bg-zinc-100 dark:bg-zinc-950/80">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                      Your Oath
                    </p>
                    {isMockMode() && (
                      <span className="text-xs font-extrabold px-1.5 py-0.5 bg-amber-400 text-zinc-950">
                        Demo · No real money
                      </span>
                    )}
                  </div>
                  <p className="text-base font-semibold text-zinc-900 dark:text-zinc-200 leading-relaxed break-words">
                    I swear to{" "}
                    <span className="text-zinc-950 dark:text-zinc-50 font-extrabold">{oathStatement}</span>
                    <span className="text-amber-600 dark:text-amber-400 font-bold text-sm">
                      {" "}[{cadence === "daily" ? "Daily Proofs" : "One-Time Proof"}]
                    </span>
                    {deadline && (
                      <>
                        {" "}by{" "}
                        <span className="text-zinc-950 dark:text-zinc-50 font-extrabold">
                          {proposal ? scheduled().toLocaleString() : new Date(deadline+"T12:00:00").toLocaleDateString("en-US", {
                            month: "long",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                      </>
                    )}
                    {isFinancial ? (
                      <>
                        {" "}or I lose{" "}
                        <span className={`font-extrabold ${isOverBudget ? "text-red-500" : "text-zinc-950 dark:text-zinc-50"}`}>
                          {formatRegionCurrency(totalStakeUsd)}
                        </span>
                        .
                      </>
                    ) : consequenceType === "social_ransom" ? (
                      <>
                        {" "}or I send my confession{photo ? " and photo" : ""} to (
                        <span className="font-bold text-zinc-950 dark:text-zinc-50">{socialPhone || "saved contact"}</span>).
                      </>
                    ) : consequenceType === "anti_charity" ? (
                      <>
                        {" "}or I support (
                        <span className="font-bold text-red-600">{antiCharityCause || "the opposing cause"}</span>).
                      </>
                    ) : consequenceType === "dare" ? (
                      <span className="break-words"> or I agree to this dare: {dare.trim() || "…"}</span>
                    ) : consequenceType === "public_shame" ? (
                      <>
                        {" "}or my excuse goes on the Wall of Shame.
                      </>
                    ) : (
                      <>{consequenceType==="rematch"?" or I owe a rematch.":" or I host the next session."}</>
                    )}
                  </p>
                </div>
              )}

              {(oathType === "duo" || oathType === "squad") && (
                <p className="text-sm text-muted">
                  {oathType==="squad"?`${maxPlayers} players`:"2 players"} · {groupMode==="weakest_link"?"First failure ends the challenge.":"Each player finishes independently."}
                  {isFinancial&&" Each player pays their own stake and fee."}
                </p>
              )}

              {isPenaltyBoxActive && (
                <div className="mb-4 p-4 bg-red-950/20 text-red-600 dark:text-red-400 space-y-1">
                  <div className="flex items-center gap-2 font-extrabold text-xs">
                    <AlertCircle className="w-4 h-4 text-red-500" />
                    LOCKED IN THE PENALTY BOX
                  </div>
                  <p className="text-xs leading-relaxed">
                    You have failed 3 consecutive oaths. The system has placed you on a 7-day timeout. Creating oaths is disabled until{" "}
                    <strong>{new Date(penaltyBoxUntil!).toLocaleDateString()} {new Date(penaltyBoxUntil!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} UTC</strong>.
                  </p>
                </div>
              )}

              {/* Overbudget alert above action buttons */}
              {isFinancial && isOverBudget && (
                <div className="flex items-center gap-2 mb-4 p-3 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="text-xs leading-tight">
                    Total required of {formatRegionCurrency(totalChargedUsd)} ({formatRegionCurrency(totalStakeUsd)} stake + 10% platform fee) exceeds wallet balance ({formatRegionCurrency(walletBalance)}). Deposit more funds.
                  </span>
                </div>
              )}

              {/* STEP 3 NAVIGATION / SUBMIT (Natural scroll flow, 100% responsive within borders) */}
              <div className="pt-4 mt-4 flex items-center gap-2 sm:gap-3 w-full">
                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  className="px-4 sm:px-5 py-3.5 sm:py-4 bg-white dark:bg-zinc-900 text-xs font-extrabold hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" /> Back
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={!oathStatement || (isFinancial && (stakeUsd <= 0 || isOverBudget)) || submitting || isPenaltyBoxActive}
                  className={`flex-1 min-w-0 flex items-center justify-center gap-2 py-3.5 sm:py-4 px-3 sm:px-4 text-xs sm:text-sm font-extrabold tracking-tight transition-all ${
                    !oathStatement || (isFinancial && (stakeUsd <= 0 || isOverBudget)) || submitting || isPenaltyBoxActive
                    ? "bg-zinc-300 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-600 cursor-not-allowed"
                    : "bg-zinc-950 text-white dark:bg-zinc-50 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 "
                  }`}
                >
                  <Zap className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {submitting
                      ? "Creating oath…"
                      : isPenaltyBoxActive
                      ? "Locked in Penalty Box"
                      : isFinancial
                      ? proposal ? "Review payment" : `Pay ${formatRegionCurrency(totalChargedUsd)} & Create Oath`
                      : "Create Oath"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* INFO MODAL */}
      {infoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-zinc-950 max-w-sm w-full p-6 relative">
            <button
              onClick={() => setInfoModal(null)}
              className="absolute top-4 right-4 text-zinc-500 hover:text-zinc-950 dark:hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-100 pr-8 mb-4">
              {infoModal.title}
            </h3>
            <p className="text-sm font-bold text-zinc-700 dark:text-zinc-400 leading-relaxed">
              {infoModal.desc}
            </p>
            <button
              onClick={() => setInfoModal(null)}
              className="mt-6 w-full py-3 bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950 font-extrabold text-xs hover:bg-zinc-800 dark:hover:bg-white"
            >
              Understood
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TypeButton({
  icon,
  label,
  sublabel,
  isActive,
  onClick,
  disabled,
  onInfo,
}: {
  icon: React.ReactNode;
  label: string;
  sublabel: string;
  isActive: boolean;
  onClick: () => void;
  disabled?: boolean;
  onInfo?: () => void;
}) {
  return (
    <div
      aria-label={label} aria-pressed={isActive} aria-disabled={disabled}
      data-picked={isActive} className={`option relative flex flex-col items-center justify-center gap-1 px-2 py-4 transition-all ${
 disabled
 ? " text-zinc-400 dark:text-zinc-600 bg-zinc-100/50 dark:bg-zinc-900/30 cursor-not-allowed opacity-40 select-none pointer-events-none"
 : isActive
 ? " bg-zinc-950 text-white dark:bg-zinc-800/80 dark:text-zinc-100 "
 : " text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-200 bg-white dark:bg-transparent"
 }`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          if (disabled) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          onClick();
        }}
        tabIndex={disabled ? -1 : 0}
        aria-label={label} aria-pressed={isActive} aria-disabled={disabled}
        className={`absolute inset-0 w-full h-full ${
          disabled ? "cursor-not-allowed pointer-events-none" : "cursor-pointer"
        }`}
      />

      {onInfo && !disabled && (
        <button aria-label={"About "+label}
          onClick={(e) => {
            e.stopPropagation();
            onInfo();
          }}
          className="absolute top-0 right-0 z-10 w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors"
        >
          <Info className="w-3.5 h-3.5" />
        </button>
      )}

      <div className="pointer-events-none flex flex-col items-center gap-1 z-0">
        {icon}
        <span className="text-xs font-bold tracking-tight text-center">{label}</span>
        <span className={`text-xs text-center ${
 disabled
 ? "text-zinc-400 dark:text-zinc-600 italic"
 : isActive
 ? "text-zinc-300 dark:text-zinc-400"
 : "text-zinc-500 dark:text-zinc-600"
 }`}>
          {disabled ? "Unavailable" : sublabel}
        </span>
      </div>
    </div>
  );
}

type Matches = Awaited<ReturnType<typeof searchUsersByUsername>>;

// Scope suggestions to this picker. Only trust a complete prefix result for narrowing.
function useUsernameMatches(raw: string) {
  const prefix = raw.trim().replace(/^@+/, "").toLowerCase();
  const query = /^[a-z0-9_]{1,24}$/.test(prefix) ? prefix : "";
  const [cache, setCache] = useState<Map<string, Matches>>(() => new Map());
  const exact = cache.get(query);
  const parent = Array.from(cache.keys()).reverse().find(key => query.startsWith(key));
  const previous = parent ? cache.get(parent) : undefined;
  const complete = !!exact || (!!previous && previous.length < USERNAME_SEARCH_LIMIT);

  useEffect(() => {
    if (!query || complete) return;
    const controller = new AbortController();
    void searchUsersByUsername(query, controller.signal).then(rows => {
      if (controller.signal.aborted || !rows.length) return;
      setCache(old => {
        const next = new Map(old);
        if (next.size >= 32) next.delete(next.keys().next().value!);
        return next.set(query, rows);
      });
    });
    return () => controller.abort();
  }, [query, complete]);

  if (!query) return [];
  return exact ?? previous?.filter(u => u.username.toLowerCase().startsWith(query)) ?? [];
}
