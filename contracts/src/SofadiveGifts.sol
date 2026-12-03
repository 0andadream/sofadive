// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice The SPACE ID Agent ID registry on BNB Smart Chain (0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F).
/// Handles are soulbound, so `handleOf` is authoritative and never changes once set.
interface IAgentIdRegistry {
    function ownerOfHandle(string calldata handle) external view returns (address);
    function handleOf(address owner) external view returns (string memory);
}

interface IERC20Min {
    function balanceOf(address) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/// @title SofadiveGifts
/// @notice Escrowed gifts between Agent IDs. A sender who holds an Agent ID locks BNB or a BEP-20
/// token for a recipient handle (e.g. `alice`), or behind a one-time claim link. The contract
/// resolves handles itself through the Agent ID registry and writes both handles into storage
/// and events, so every receipt reads `matt1263 -> alice` instead of two hex addresses.
///
/// Owner powers: none. There is no owner, no admin, no fee, no pause, no upgrade and no way for
/// anyone except the recipient (or the link holder) to take a gift. The only other exit is the
/// sender's own refund, and only after the gift's expiry.
contract SofadiveGifts {
    enum Kind {
        Handle,
        Link
    }

    enum Status {
        None,
        Open,
        Claimed,
        Refunded
    }

    struct Gift {
        address sender;
        address token; // address(0) = native BNB
        uint256 amount;
        address linkSigner; // Link gifts only: the throwaway key that signs the claim
        address claimer;
        uint64 createdAt;
        uint64 expiresAt;
        Kind kind;
        Status status;
        string fromHandle;
        string toHandle; // Handle gifts: the recipient. Link gifts: empty until claimed.
        string claimerHandle; // Agent ID of the claimer, if they have one
        string message;
    }

    uint64 public constant MIN_TTL = 1 days;
    uint64 public constant MAX_TTL = 365 days;
    uint256 public constant MAX_MESSAGE_BYTES = 280;

    IAgentIdRegistry public immutable registry;

    uint256 public giftCount;
    mapping(uint256 => Gift) private _gifts;
    uint256 private _lock = 1;

    event GiftCreated(
        uint256 indexed id,
        bytes32 indexed fromHandleHash,
        bytes32 indexed toHandleHash,
        Kind kind,
        address sender,
        string fromHandle,
        string toHandle,
        address token,
        uint256 amount,
        uint64 expiresAt,
        string message
    );
    event GiftClaimed(
        uint256 indexed id,
        bytes32 indexed fromHandleHash,
        address indexed claimer,
        string fromHandle,
        string claimerHandle,
        address token,
        uint256 amount
    );
    event GiftRefunded(uint256 indexed id, address indexed sender, string fromHandle, address token, uint256 amount);

    error NoAgentId();
    error UnknownHandle();
    error CannotGiftSelf();
    error BadTtl();
    error MessageTooLong();
    error BadValue();
    error ZeroAmount();
    error NotOpen();
    error WrongKind();
    error NotRecipient();
    error BadSignature();
    error NotSender();
    error NotExpired();
    error TransferFailed();
    error Reentrancy();

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(IAgentIdRegistry _registry) {
        registry = _registry;
    }

    // ---------------------------------------------------------------- create

    /// @notice Gift `amount` of `token` (address(0) for BNB) to the Agent ID `toHandle`.
    /// For a BEP-20, approve exactly `amount` to this contract first.
    function giftToHandle(string calldata toHandle, address token, uint256 amount, uint64 ttl, string calldata message)
        external
        payable
        nonReentrant
        returns (uint256 id)
    {
        string memory fromHandle = _requireHandle(msg.sender);
        if (registry.ownerOfHandle(toHandle) == address(0)) revert UnknownHandle();
        if (keccak256(bytes(toHandle)) == keccak256(bytes(fromHandle))) revert CannotGiftSelf();
        id = _create(Kind.Handle, fromHandle, toHandle, address(0), token, amount, ttl, message);
    }

    /// @notice Gift behind a claim link. `linkSigner` is the address of a throwaway key that lives
    /// only in the link (e.g. in the URL fragment). Whoever holds the link can claim to any address.
    function giftByLink(address linkSigner, address token, uint256 amount, uint64 ttl, string calldata message)
        external
        payable
        nonReentrant
        returns (uint256 id)
    {
        if (linkSigner == address(0)) revert BadSignature();
        string memory fromHandle = _requireHandle(msg.sender);
        id = _create(Kind.Link, fromHandle, "", linkSigner, token, amount, ttl, message);
    }

    // ---------------------------------------------------------------- claim

    /// @notice Claim a handle gift. Only the wallet that holds the recipient Agent ID can claim.
    function claim(uint256 id) external nonReentrant {
        Gift storage g = _gifts[id];
        if (g.status != Status.Open) revert NotOpen();
        if (g.kind != Kind.Handle) revert WrongKind();
        string memory mine = registry.handleOf(msg.sender);
        if (bytes(mine).length == 0 || keccak256(bytes(mine)) != keccak256(bytes(g.toHandle))) revert NotRecipient();
        _settle(id, g, msg.sender, mine);
    }

    /// @notice Claim a link gift to `to`. `signature` is the link key's EIP-191 signature over
    /// `claimDigest(id, to)`. Binding `to` stops anyone who sees the transaction from redirecting it.
    function claimWithLink(uint256 id, address to, bytes calldata signature) external nonReentrant {
        Gift storage g = _gifts[id];
        if (g.status != Status.Open) revert NotOpen();
        if (g.kind != Kind.Link) revert WrongKind();
        if (to == address(0)) revert BadSignature();
        if (_recover(_ethSigned(claimDigest(id, to)), signature) != g.linkSigner) revert BadSignature();
        string memory theirs = registry.handleOf(to);
        if (bytes(theirs).length != 0) g.toHandle = theirs;
        _settle(id, g, to, theirs);
    }

    /// @notice Sender takes an unclaimed gift back after it expires.
    function refund(uint256 id) external nonReentrant {
        Gift storage g = _gifts[id];
        if (g.status != Status.Open) revert NotOpen();
        if (msg.sender != g.sender) revert NotSender();
        if (block.timestamp < g.expiresAt) revert NotExpired();
        g.status = Status.Refunded;
        _push(g.token, g.sender, g.amount);
        emit GiftRefunded(id, g.sender, g.fromHandle, g.token, g.amount);
    }

    // ---------------------------------------------------------------- views

    function getGift(uint256 id) external view returns (Gift memory) {
        return _gifts[id];
    }

    function claimDigest(uint256 id, address to) public view returns (bytes32) {
        return keccak256(abi.encode(keccak256("Sofadive.claimWithLink"), block.chainid, address(this), id, to));
    }

    // ---------------------------------------------------------------- internal

    function _requireHandle(address who) internal view returns (string memory h) {
        h = registry.handleOf(who);
        if (bytes(h).length == 0) revert NoAgentId();
    }

    function _create(
        Kind kind,
        string memory fromHandle,
        string memory toHandle,
        address linkSigner,
        address token,
        uint256 amount,
        uint64 ttl,
        string calldata message
    ) internal returns (uint256 id) {
        if (ttl < MIN_TTL || ttl > MAX_TTL) revert BadTtl();
        if (bytes(message).length > MAX_MESSAGE_BYTES) revert MessageTooLong();
        if (amount == 0) revert ZeroAmount();

        uint256 received;
        if (token == address(0)) {
            if (msg.value != amount) revert BadValue();
            received = amount;
        } else {
            if (msg.value != 0) revert BadValue();
            uint256 before = IERC20Min(token).balanceOf(address(this));
            _call(token, abi.encodeCall(IERC20Min.transferFrom, (msg.sender, address(this), amount)));
            received = IERC20Min(token).balanceOf(address(this)) - before; // fee-on-transfer safe
            if (received == 0) revert ZeroAmount();
        }

        id = ++giftCount;
        uint64 expiresAt = uint64(block.timestamp) + ttl;
        Gift storage g = _gifts[id];
        g.sender = msg.sender;
        g.token = token;
        g.amount = received;
        g.linkSigner = linkSigner;
        g.createdAt = uint64(block.timestamp);
        g.expiresAt = expiresAt;
        g.kind = kind;
        g.status = Status.Open;
        g.fromHandle = fromHandle;
        g.toHandle = toHandle;
        g.message = message;

        emit GiftCreated(
            id,
            keccak256(bytes(fromHandle)),
            keccak256(bytes(toHandle)),
            kind,
            msg.sender,
            fromHandle,
            toHandle,
            token,
            received,
            expiresAt,
            message
        );
    }

    function _settle(uint256 id, Gift storage g, address to, string memory claimerHandle) internal {
        g.status = Status.Claimed;
        g.claimer = to;
        g.claimerHandle = claimerHandle;
        _push(g.token, to, g.amount);
        emit GiftClaimed(id, keccak256(bytes(g.fromHandle)), to, g.fromHandle, claimerHandle, g.token, g.amount);
    }

    function _push(address token, address to, uint256 amount) internal {
        if (token == address(0)) {
            (bool ok,) = to.call{value: amount}("");
            if (!ok) revert TransferFailed();
        } else {
            _call(token, abi.encodeCall(IERC20Min.transfer, (to, amount)));
        }
    }

    /// @dev Works with tokens that return nothing (USDT-style) as well as bool.
    function _call(address token, bytes memory data) internal {
        (bool ok, bytes memory ret) = token.call(data);
        if (!ok || (ret.length != 0 && !abi.decode(ret, (bool))) || token.code.length == 0) revert TransferFailed();
    }

    function _ethSigned(bytes32 h) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", h));
    }

    function _recover(bytes32 digest, bytes calldata sig) internal pure returns (address) {
        if (sig.length != 65) revert BadSignature();
        bytes32 r = bytes32(sig[0:32]);
        bytes32 s = bytes32(sig[32:64]);
        uint8 v = uint8(sig[64]);
        if (v < 27) v += 27;
        // reject malleable high-s signatures
        if (uint256(s) > 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0) revert BadSignature();
        address signer = ecrecover(digest, v, r, s);
        if (signer == address(0)) revert BadSignature();
        return signer;
    }
}
